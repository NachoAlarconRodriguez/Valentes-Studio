import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { resolveSafeOrigin, sendPasswordResetEmail } from '@/lib/email';

const NEUTRAL_SUCCESS_MESSAGE =
  'Si el correo está registrado y habilitado, recibirás un enlace de recuperación en los próximos minutos.';

export async function POST(req: Request) {
  try {
    const { email } = await req.json();

    if (!email || typeof email !== 'string' || !email.trim().includes('@')) {
      return NextResponse.json(
        { error: 'Por favor, ingresa un correo electrónico válido.' },
        { status: 400 }
      );
    }

    const cleanEmail = email.trim().toLowerCase();
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        { error: 'Las variables de entorno de Supabase no están configuradas correctamente.' },
        { status: 500 }
      );
    }

    // 1. Initialize Supabase Admin client with service role key
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    });

    // 2. Verify the specialist exists, is active, and has admin/staff panel access enabled
    const { data: specialist, error: specErr } = await supabaseAdmin
      .from('specialists')
      .select('*')
      .ilike('email', cleanEmail)
      .maybeSingle();

    if (specErr) {
      console.error('[reset-password] Error consultando tabla specialists:', specErr.message);
      return NextResponse.json(
        { error: 'No se pudo procesar la solicitud en este momento.' },
        { status: 500 }
      );
    }

    if (!specialist || specialist.is_active === false || specialist.can_access_admin === false) {
      // Respuesta neutra para evitar enumeración de correos registrados o bloqueados
      return NextResponse.json({ success: true, message: NEUTRAL_SUCCESS_MESSAGE });
    }

    // 3. Resolve safe origin and matching brand from request headers/whitelist
    const { origin, brand } = resolveSafeOrigin(req);

    // 4. Generate recovery token_hash using Supabase Admin Auth API
    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email: cleanEmail,
      options: {
        redirectTo: `${origin}/admin`
      }
    });

    if (linkError) {
      console.error('[reset-password] Error al generar enlace de recuperación:', linkError.message);
      // Si el correo no existe en Auth, mantener respuesta neutra
      return NextResponse.json({ success: true, message: NEUTRAL_SUCCESS_MESSAGE });
    }

    const tokenHash = linkData?.properties?.hashed_token;

    if (!tokenHash) {
      console.error('[reset-password] Supabase no devolvió hashed_token en generateLink');
      return NextResponse.json(
        { error: 'No se pudo generar el token de recuperación.' },
        { status: 500 }
      );
    }

    // 5. Build direct recovery URL pointing to /admin?recovery_token=... (compatible with @supabase/ssr & anti-scanner safe)
    const resetLink = `${origin}/admin?recovery_token=${encodeURIComponent(tokenHash)}`;

    // 6. Send styled email directly via Brevo helper (no internal HTTP self-fetch)
    await sendPasswordResetEmail({
      email: cleanEmail,
      recipientName: specialist.name || undefined,
      resetLink,
      brand
    });

    return NextResponse.json({ success: true, message: NEUTRAL_SUCCESS_MESSAGE });
  } catch (error: unknown) {
    console.error('[reset-password] Error en endpoint:', error);
    const message = error instanceof Error ? error.message : 'Error interno del servidor.';
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}

