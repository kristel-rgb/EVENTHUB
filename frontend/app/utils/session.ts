// Sesión: cookies, a dónde va cada rol y qué puede ver.
// - eh_session: el token de acceso (dura 15 min) para que el servidor arme la página con la sesión.
// - eh_auth: solo un "1" que dice "esta persona ingresó" (7 días). Sirve para saber si vale la pena
//   pedir un token nuevo al recargar. No tiene datos ni permite entrar a nada.
// - refreshToken: la pone el BACKEND, es httpOnly (JavaScript no la puede leer) y es la que renueva la sesión.
import type { Role } from '~/types/models'

export const SESSION_COOKIE = 'eh_session'
export const AUTH_FLAG_COOKIE = 'eh_auth'
/** Lo que dura la sesión sin volver a ingresar (igual que el refresh token del backend) */
const AUTH_FLAG_DAYS = 7

/** Para leerla con useCookie (en el plugin, que corre en servidor y navegador) */
export const sessionCookieOptions = () => ({
  path: '/',
  sameSite: 'lax' as const,
  secure: !import.meta.dev,
  decode: (v: string) => decodeURIComponent(v), // el token es texto: que no se convierta en número
})

/** Guarda o borra la cookie desde el navegador (después de ingresar o al cerrar sesión) */
export function writeSessionCookie(token: string | null, expiresAt?: string | null) {
  if (!import.meta.client) return
  const secure = location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = token
    ? `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; SameSite=Lax${secure}${expiresAt ? `; Expires=${new Date(expiresAt).toUTCString()}` : ''}`
    : `${SESSION_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`
}

/**
 * Marca "ingresó" (true), la borra al cerrar sesión (false) o anota que la sesión venció ('expired',
 * por 10 minutos) para que Ingresar muestre "Tu sesión venció" aunque se recargue la página.
 */
export function writeAuthFlag(state: boolean | 'expired') {
  if (!import.meta.client) return
  const secure = location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = state === true
    ? `${AUTH_FLAG_COOKIE}=1; Path=/; SameSite=Lax; Max-Age=${AUTH_FLAG_DAYS * 86_400}${secure}`
    : state === 'expired'
      ? `${AUTH_FLAG_COOKIE}=expired; Path=/; SameSite=Lax; Max-Age=600${secure}`
      : `${AUTH_FLAG_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`
}

/** ¿La sesión venció hace poco en este navegador? */
export function hasExpiredFlag() {
  return import.meta.client && document.cookie.split('; ').some(c => c === `${AUTH_FLAG_COOKIE}=expired`)
}

/** ¿Esta persona ingresó en este navegador? (lee la marca) */
export function hasAuthFlag() {
  return import.meta.client && document.cookie.split('; ').some(c => c === `${AUTH_FLAG_COOKIE}=1`)
}

/** Nombre para mostrar de cada rol */
export const roleLabel: Record<Role, string> = {
  attendee: 'Cliente',
  organizer: 'Organización',
  admin: 'Super Admin',
}

/** ¿Puede entrar al panel de organizar eventos? */
export const canOrganize = (role: Role | null | undefined) => role === 'organizer' || role === 'admin'

/** Página de inicio de cada rol después de ingresar */
export const homeForRole = (role: Role | null | undefined) => (role === 'admin' ? '/admin' : role === 'organizer' ? '/organizador' : '/')

/** Solo se aceptan redirecciones internas (evita mandar al usuario a otro sitio) */
export function safeRedirect(value: unknown) {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : null
}
