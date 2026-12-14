import { randomBytes } from 'crypto';

export interface BrandConfig {
  key: 'barberia' | 'peluqueria' | 'terapias' | 'default';
  name: string;
  senderEmail: string;
  domain: string;
  logoUrl: string;
  color: string;
  accentColor: string;
  description: string;
}

export const BRAND_CONFIGS: Record<string, BrandConfig> = {
  barberia: {
    key: 'barberia',
    name: 'Valentes Barber Studio',
    senderEmail: 'contacto@valentes.cl',
    domain: 'https://www.valentes.cl',
    logoUrl: 'https://www.valentes.cl/hands-logo-v4.png',
    color: '#D48C37', // Dorado Cálido
    accentColor: '#CD7F32',
    description: 'Santuario de Barbería Tradicional'
  },
  peluqueria: {
    key: 'peluqueria',
    name: 'Alma Bela Studio',
    senderEmail: 'contacto@almabela.cl',
    domain: 'https://www.almabela.cl',
    logoUrl: 'https://www.almabela.cl/peluqueria-logo-v6.png',
    color: '#C5A059', // Dorado Brillante
    accentColor: '#CD7F32',
    description: 'Peluquería de Autor'
  },
  terapias: {
    key: 'terapias',
    name: 'Jefferson Leonardo Terapias Holísticas',
    senderEmail: 'contacto@jeffersonlopes.cl',
    domain: 'https://www.jeffersonlopes.cl',
    logoUrl: 'https://www.jeffersonlopes.cl/terapias-logo-v11.png',
    color: '#E2E0D8', // Platino/Plata
    accentColor: '#9CA3AF',
    description: 'Terapias Holísticas'
  }
};

export const DEFAULT_BRAND: BrandConfig = {
  key: 'default',
  name: 'Santuario de Bienestar',
  senderEmail: 'contacto@valentes.cl',
  domain: 'https://www.valentes.cl',
  logoUrl: 'https://www.valentes.cl/hands-logo-v4.png',
  color: '#C5A059',
  accentColor: '#CD7F32',
  description: 'Santuario de Bienestar'
};

export function getBrand(category?: string | null): BrandConfig {
  if (!category) return DEFAULT_BRAND;
  return BRAND_CONFIGS[category] || DEFAULT_BRAND;
}

const ALLOWED_HOST_ORIGINS: Record<
  string,
  { origin: string; brandKey: 'barberia' | 'peluqueria' | 'terapias' }
> = {
  'valentes.cl': { origin: 'https://www.valentes.cl', brandKey: 'barberia' },
  'www.valentes.cl': { origin: 'https://www.valentes.cl', brandKey: 'barberia' },
  'almabela.cl': { origin: 'https://www.almabela.cl', brandKey: 'peluqueria' },
  'www.almabela.cl': { origin: 'https://www.almabela.cl', brandKey: 'peluqueria' },
  'jeffersonlopes.cl': { origin: 'https://www.jeffersonlopes.cl', brandKey: 'terapias' },
  'www.jeffersonlopes.cl': { origin: 'https://www.jeffersonlopes.cl', brandKey: 'terapias' },
  'valentes-studio.vercel.app': { origin: 'https://valentes-studio.vercel.app', brandKey: 'barberia' }
};

/**
 * Resuelve un origin seguro validado contra whitelist y la marca correspondiente al dominio.
 * Evita Host/Origin Header Injection al generar enlaces de recuperación.
 */
export function resolveSafeOrigin(req: Request): { origin: string; brand: BrandConfig } {
  const candidates: string[] = [];

  const originHeader = req.headers.get('origin');
  if (originHeader) candidates.push(originHeader);

  const forwardedHost = req.headers.get('x-forwarded-host');
  const forwardedProto = req.headers.get('x-forwarded-proto') || 'https';
  if (forwardedHost) {
    const firstHost = forwardedHost.split(',')[0].trim();
    candidates.push(`${forwardedProto}://${firstHost}`);
  }

  const hostHeader = req.headers.get('host');
  if (hostHeader) {
    const proto = hostHeader.includes('localhost') || hostHeader.startsWith('127.0.0.1') ? 'http' : 'https';
    candidates.push(`${proto}://${hostHeader}`);
  }

  try {
    candidates.push(new URL(req.url).origin);
  } catch {
    // ignore malformed url
  }

  const isDev = process.env.NODE_ENV !== 'production';

  for (const candidate of candidates) {
    try {
      const parsed = new URL(candidate);
      const hostname = parsed.hostname.toLowerCase();
      const hostWithPort = parsed.host.toLowerCase();

      const matched = ALLOWED_HOST_ORIGINS[hostname];
      if (matched) {
        return {
          origin: matched.origin,
          brand: getBrand(matched.brandKey)
        };
      }

      if (
        isDev &&
        (hostname === 'localhost' || hostname === '127.0.0.1') &&
        (parsed.protocol === 'http:' || parsed.protocol === 'https:')
      ) {
        return {
          origin: `${parsed.protocol}//${hostWithPort}`,
          brand: getBrand('barberia')
        };
      }
    } catch {
      // try next candidate
    }
  }

  return {
    origin: 'https://www.valentes.cl',
    brand: getBrand('barberia')
  };
}

export function generateEmailHtml({
  brand,
  title,
  subtitle,
  bodyContentHtml,
  detailsHtml = '',
  buttonText = '',
  buttonUrl = ''
}: {
  brand: BrandConfig;
  title: string;
  subtitle: string;
  bodyContentHtml: string;
  detailsHtml?: string;
  buttonText?: string;
  buttonUrl?: string;
}) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      background-color: #070707;
      color: #e5e5e5;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .wrapper {
      width: 100%;
      background-color: #070707;
      padding: 40px 0;
    }
    .container {
      max-width: 600px;
      margin: 0 auto;
      background-color: #0a0a0a;
      border: 1px solid #1a1a1a;
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.85);
    }
    .header {
      background-color: #000000;
      padding: 40px 20px;
      text-align: center;
      border-bottom: 1px solid #111111;
    }
    .logo {
      height: 70px;
      width: auto;
      margin-bottom: 15px;
      display: inline-block;
    }
    .brand-name {
      font-size: 18px;
      font-weight: 700;
      letter-spacing: 0.25em;
      color: ${brand.color};
      text-transform: uppercase;
      margin-top: 5px;
    }
    .brand-desc {
      font-size: 8px;
      letter-spacing: 0.35em;
      color: #888888;
      text-transform: uppercase;
      margin-top: 5px;
    }
    .content {
      padding: 40px 30px;
    }
    .title {
      font-size: 24px;
      font-weight: 600;
      color: #ffffff;
      margin-top: 0;
      margin-bottom: 8px;
      letter-spacing: 0.02em;
    }
    .subtitle {
      font-size: 11px;
      color: ${brand.color};
      text-transform: uppercase;
      letter-spacing: 0.15em;
      margin-bottom: 30px;
      font-weight: 600;
    }
    .body-text {
      font-size: 15px;
      line-height: 1.6;
      color: #cccccc;
      margin-bottom: 30px;
    }
    .details-box {
      background-color: #111111;
      border: 1px solid #1f1f1f;
      border-radius: 12px;
      padding: 22px;
      margin-bottom: 30px;
    }
    .details-title {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.15em;
      color: ${brand.color};
      font-weight: 700;
      margin-bottom: 15px;
      border-bottom: 1px solid #1f1f1f;
      padding-bottom: 8px;
    }
    .details-row {
      padding: 10px 0;
      border-bottom: 1px solid #1a1a1a;
      display: table;
      width: 100%;
    }
    .details-row:last-child {
      border-bottom: none;
    }
    .details-label {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #888888;
      display: table-cell;
      width: 40%;
      text-align: left;
    }
    .details-value {
      font-size: 13px;
      font-weight: 600;
      color: #ffffff;
      display: table-cell;
      width: 60%;
      text-align: right;
    }
    .btn-container {
      text-align: center;
      margin: 30px 0;
    }
    .btn {
      display: inline-block;
      padding: 15px 36px;
      background-color: ${brand.color};
      color: #000000 !important;
      text-decoration: none;
      font-weight: 700;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.15em;
      border-radius: 50px;
      box-shadow: 0 4px 15px rgba(0, 0, 0, 0.4);
    }
    .footer {
      background-color: #000000;
      padding: 30px 20px;
      text-align: center;
      border-top: 1px solid #111111;
      font-size: 11px;
      color: #666666;
      line-height: 1.6;
    }
    .footer-links {
      margin-top: 15px;
    }
    .footer-links a {
      color: #888888;
      text-decoration: none;
      margin: 0 10px;
    }
    .footer-links a:hover {
      color: #ffffff;
    }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="container">
      <div class="header">
        <img class="logo" src="${brand.logoUrl}" alt="${brand.name} Logo">
        <div class="brand-name">${brand.name}</div>
        <div class="brand-desc">${brand.description}</div>
      </div>
      <div class="content">
        <div class="title">${title}</div>
        <div class="subtitle">${subtitle}</div>
        <div class="body-text">${bodyContentHtml}</div>
        
        ${detailsHtml ? `
        <div class="details-box">
          ${detailsHtml}
        </div>
        ` : ''}

        ${buttonText && buttonUrl ? `
        <div class="btn-container">
          <a class="btn" href="${buttonUrl}">${buttonText}</a>
        </div>
        ` : ''}
      </div>
      <div class="footer">
        © ${new Date().getFullYear()} ${brand.name}. Todos los derechos reservados.
        <br>
        Si tienes dudas o necesitas reagendar, contáctanos directamente.
        <div class="footer-links">
          <a href="${brand.domain}">Sitio Web</a> | 
          <a href="mailto:${brand.senderEmail}">Contacto</a>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

export async function sendBrevoEmail(payload: {
  sender: { name: string; email: string };
  to: { email: string; name?: string }[];
  subject: string;
  htmlContent: string;
}) {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    throw new Error('BREVO_API_KEY no está configurado en .env.local');
  }

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'accept': 'application/json',
      'api-key': apiKey,
      'content-type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Error en la llamada a Brevo API: ${response.status} - ${errorText}`);
  }

  return response.json();
}

export async function sendPasswordResetEmail({
  email,
  recipientName,
  resetLink,
  brand = DEFAULT_BRAND
}: {
  email: string;
  recipientName?: string;
  resetLink: string;
  brand?: BrandConfig;
}) {
  const greeting = recipientName ? `Hola, <strong>${recipientName}</strong>.` : 'Hola.';
  const subject = `Recuperación de Contraseña - ${brand.name}`;
  const title = 'Restablecer tu Contraseña';
  const subtitle = 'Consola de Control';
  const bodyContentHtml = `<p>${greeting}</p>
      <p>Hemos recibido una solicitud para restablecer la contraseña de tu cuenta de acceso a la Consola de Control de <strong>${brand.name}</strong>.</p>
      <p>Si no realizaste esta solicitud, puedes ignorar este correo de forma segura. Tu contraseña actual seguirá siendo válida.</p>
      <p>Para definir una nueva contraseña, haz clic en el botón a continuación. Este enlace expira en <strong>1 hora</strong> y es de un solo uso.</p>`;

  const htmlContent = generateEmailHtml({
    brand,
    title,
    subtitle,
    bodyContentHtml,
    buttonText: 'Restablecer Contraseña',
    buttonUrl: resetLink
  });

  return sendBrevoEmail({
    sender: { name: brand.name, email: brand.senderEmail },
    to: [{ email, ...(recipientName ? { name: recipientName } : {}) }],
    subject,
    htmlContent
  });
}

export function generateSecureRandomPassword(): string {
  return randomBytes(24).toString('base64url');
}

export function resolveWelcomeTargetForCategory(
  primaryCategory?: string | null,
  req?: Request
): { origin: string; brand: BrandConfig } {
  const brand = getBrand(primaryCategory || 'barberia');

  if (process.env.NODE_ENV !== 'production' && req) {
    const safeFromReq = resolveSafeOrigin(req);
    if (safeFromReq.origin.includes('localhost') || safeFromReq.origin.includes('127.0.0.1')) {
      return { origin: safeFromReq.origin, brand };
    }
  }

  return {
    origin: brand.domain,
    brand
  };
}

const AGENDA_DISPLAY_NAMES: Record<string, string> = {
  barberia: 'Barbería',
  peluqueria: 'Peluquería',
  terapias: 'Terapias Holísticas'
};

export async function sendStaffWelcomeEmail({
  email,
  recipientName,
  role,
  assignedAgendas,
  activationLink,
  brand = DEFAULT_BRAND
}: {
  email: string;
  recipientName: string;
  role?: string;
  assignedAgendas?: string[];
  activationLink: string;
  brand?: BrandConfig;
}) {
  const agendasText =
    Array.isArray(assignedAgendas) && assignedAgendas.length > 0
      ? assignedAgendas.map((ag) => AGENDA_DISPLAY_NAMES[ag] || ag).join(' · ')
      : 'Agenda Asignada';

  const subject = `Bienvenido a ${brand.name} — Activa tu acceso al Panel`;
  const title = '¡Bienvenido al Equipo!';
  const subtitle = 'Activación de Cuenta de Staff';
  const bodyContentHtml = `<p>Hola, <strong>${recipientName}</strong>.</p>
      <p>Tu cuenta de acceso a la Consola de Control de <strong>${brand.name}</strong> ya ha sido habilitada.</p>
      <p>Haz clic en el botón a continuación para crear tu contraseña personal e ingresar directamente a tu agenda. Este enlace expira en <strong>1 hora</strong> y es de un solo uso.</p>
      <p style="font-size: 13px; color: #999999;">Si el enlace vence antes de abrirlo, puedes generar uno nuevo en cualquier momento desde la opción <strong>"¿Olvidaste tu contraseña?"</strong> en el panel de acceso.</p>`;

  const detailsHtml = `
      <div class="details-title">Datos de tu Cuenta</div>
      <div class="details-row">
        <div class="details-label">Correo de acceso</div>
        <div class="details-value">${email}</div>
      </div>
      <div class="details-row">
        <div class="details-label">Rol</div>
        <div class="details-value">${role || 'Profesional'}</div>
      </div>
      <div class="details-row">
        <div class="details-label">Agendas asignadas</div>
        <div class="details-value">${agendasText}</div>
      </div>
    `;

  const htmlContent = generateEmailHtml({
    brand,
    title,
    subtitle,
    bodyContentHtml,
    detailsHtml,
    buttonText: 'Activar Cuenta y Crear Contraseña',
    buttonUrl: activationLink
  });

  return sendBrevoEmail({
    sender: { name: brand.name, email: brand.senderEmail },
    to: [{ email, name: recipientName }],
    subject,
    htmlContent
  });
}

