// Reemplaza con tus URLs desplegadas en Cloudflare Workers
export const MS1_AUTH_URL = 'https://livemarket-ms-auth.jasoncortezreyes.workers.dev';
export const MS4_LOGISTICS_URL = 'https://livemarket-ms-logistic.soportenonis.workers.dev';

// Helper para decodificar el payload del JWT en React Native sin librerías pesadas
function decodeJwtPayload(token: string): any {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

export async function loginDriver(email: string, password: string) {
  const response = await fetch(`${MS1_AUTH_URL.replace(/\/$/, '')}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  const json: any = await response.json();
  if (!response.ok || !json.success) {
    throw new Error(json.error?.message || json.error || 'Credenciales incorrectas');
  }

  // Extraer token independientemente del formato de MS1
  const token = json.data?.access_token || json.data?.token || json.access_token || json.token;
  if (!token) {
    throw new Error('El servidor no retornó un token de autenticación');
  }

  // 1. Intentar obtener el rol desde el cuerpo JSON
  let role = json.data?.user?.role || json.user?.role || json.data?.role;
  let user = json.data?.user || json.user || {};

  // 2. Si no vino en el JSON, extraerlo directamente del JWT firmado por MS1
  const payload = decodeJwtPayload(token);
  if (payload) {
    role = role || payload.role || payload.user_metadata?.role || payload.app_metadata?.role;
    user = {
      id: payload.sub || user.id,
      email: payload.email || user.email || email,
      full_name: payload.name || payload.user_metadata?.full_name || user.full_name || 'Repartidor',
      role: role,
    };
  }

  // Validación estricta del rol DRIVER (insensible a mayúsculas/minúsculas)
  if (String(role).toUpperCase() !== 'DRIVER') {
    throw new Error(`Esta cuenta tiene rol "${role || 'DESCONOCIDO'}", se requiere rol DRIVER`);
  }

  return { token, user };
}

export async function fetchWithAuth(endpoint: string, token: string, options: RequestInit = {}) {
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
    ...(options.headers || {}),
  };

  const response = await fetch(`${MS4_LOGISTICS_URL.replace(/\/$/, '')}${endpoint}`, {
    ...options,
    headers,
  });

  const json: any = await response.json();
  if (!response.ok || json.success === false) {
    throw new Error(json.error?.message || json.error || json.message || 'Error en la operación');
  }
  return json;
}