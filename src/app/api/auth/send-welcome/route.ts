import { NextResponse } from 'next/server';
import { createClient as createSupabaseAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabaseClient } from '@/utils/supabase/server';
import {
  generateSecureRandomPassword,
  resolveWelcomeTargetForCategory,
  sendStaffWelcomeEmail
} from '@/lib/email';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { specialistId, email } = body as { specialistId?: string; email?: string };

    if (!specialistId && !email) {
      return NextResponse.json(
        { error: 'Se requiere specialistId o email del profesional.' },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        { error: 'Las variables de entorno de Supabase no están configuradas correctamente.' },
        { status: 500 }
      );
    }

    // 1. Verificar sesión autenticada del solicitante vía @supabase/ssr
    const serverSupabase = await createServerSupabaseClient();
    const {
      data: { user: requesterUser },
      error: authErr
    } = await serverSupabase.auth.getUser();

    if (authErr || !requesterUser?.email) {
      return NextResponse.json(
        { error: 'No autenticado. Debes iniciar sesión como administrador.' },
        { status: 401 }
      );
    }

    // 2. Cliente Admin con Service Role Key
    const supabaseAdmin = createSupabaseAdminClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    });

    // 3. Verificar que el solicitante es administrador activo
    const { data: requesterSpec, error: reqSpecErr } = await supabaseAdmin
      .from('specialists')
      .select('*')
      .ilike('email', requesterUser.email.trim().toLowerCase())
      .maybeSingle();

    if (
      reqSpecErr ||
      !requesterSpec ||
      requesterSpec.profile_type !== 'admin' ||
      requesterSpec.is_active === false ||
      requesterSpec.can_access_admin === false
    ) {
      return NextResponse.json(
        { error: 'Permisos insuficientes. Solo administradores pueden reenviar invitaciones.' },
        { status: 403 }
      );
    }

    // 4. Buscar especialista destino
    let targetSpec: Record<string, unknown> | null = null;
    if (specialistId) {
      const { data } = await supabaseAdmin
        .from('specialists')
        .select('*')
        .eq('id', specialistId)
        .maybeSingle();
      targetSpec = data;
    }

    if (!targetSpec && email) {
      const { data } = await supabaseAdmin
        .from('specialists')
        .select('*')
        .ilike('email', String(email).trim().toLowerCase())
        .maybeSingle();
      targetSpec = data;
    }

    if (!targetSpec) {
      return NextResponse.json(
        { error: 'No se encontró al profesional especificado.' },
        { status: 404 }
      );
    }

    if (targetSpec.is_active === false) {
      return NextResponse.json(
        { error: 'No se puede enviar invitación a un profesional inactivo.' },
        { status: 400 }
      );
    }

    if (targetSpec.can_access_admin === false) {
      return NextResponse.json(
        { error: 'Este profesional tiene el acceso al panel deshabilitado.' },
        { status: 400 }
      );
    }

    const targetEmail = String(targetSpec.email || '').trim().toLowerCase();
    const targetName = String(targetSpec.name || 'Profesional').trim();
    const targetRole = String(targetSpec.role || 'Profesional').trim();
    const assignedAgendas: string[] = Array.isArray(targetSpec.assigned_agendas)
      ? (targetSpec.assigned_agendas as string[])
      : ['barberia'];

    if (!targetEmail || !targetEmail.includes('@')) {
      return NextResponse.json(
        { error: 'El profesional no tiene un correo electrónico válido registrado.' },
        { status: 400 }
      );
    }

    // 5. Resolver marca y origen según la agenda principal asignada al profesional
    const { origin, brand } = resolveWelcomeTargetForCategory(assignedAgendas[0], req);

    // 6. Generar token de activación (si no existe aún en Supabase Auth, crear cuenta primero)
    let { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email: targetEmail,
      options: {
        redirectTo: `${origin}/admin`
      }
    });

    if (linkError) {
      const errLower = (linkError.message || '').toLowerCase();
      if (errLower.includes('not found') || errLower.includes('no user') || errLower.includes('unable to find')) {
        const nameParts = targetName.split(/\s+/);
        const { error: createAuthErr } = await supabaseAdmin.auth.admin.createUser({
          email: targetEmail,
          password: generateSecureRandomPassword(),
          email_confirm: true,
          user_metadata: {
            require_password_change: true,
            firstName: nameParts[0] || targetName,
            lastName: nameParts.slice(1).join(' ') || ''
          }
        });

        if (createAuthErr) {
          console.error('[send-welcome] Error creando cuenta Auth faltante:', createAuthErr.message);
          return NextResponse.json(
            { error: `No se pudo crear la cuenta de acceso: ${createAuthErr.message}` },
            { status: 500 }
          );
        }

        const retryLink = await supabaseAdmin.auth.admin.generateLink({
          type: 'recovery',
          email: targetEmail,
          options: {
            redirectTo: `${origin}/admin`
          }
        });
        linkData = retryLink.data;
        linkError = retryLink.error;
      }
    }

    if (linkError) {
      console.error('[send-welcome] Error generando enlace:', linkError.message);
      return NextResponse.json(
        { error: `No se pudo generar el enlace de activación: ${linkError.message}` },
        { status: 500 }
      );
    }

    const tokenHash = linkData?.properties?.hashed_token;
    if (!tokenHash) {
      return NextResponse.json(
        { error: 'No se pudo obtener el token de activación desde Supabase.' },
        { status: 500 }
      );
    }

    // 7. Enviar correo de bienvenida con enlace directo a /admin?recovery_token=...&mode=welcome
    const activationLink = `${origin}/admin?recovery_token=${encodeURIComponent(tokenHash)}&mode=welcome`;

    await sendStaffWelcomeEmail({
      email: targetEmail,
      recipientName: targetName,
      role: targetRole,
      assignedAgendas,
      activationLink,
      brand
    });

    return NextResponse.json({
      success: true,
      email: targetEmail,
      message: `Correo de activación enviado con éxito a ${targetEmail}.`
    });
  } catch (error: unknown) {
    console.error('[send-welcome] Error inesperado:', error);
    const message = error instanceof Error ? error.message : 'Error interno del servidor.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
