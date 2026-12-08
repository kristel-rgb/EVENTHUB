// Cliente HTTP central: todas las llamadas a la API pasan por aquí.
// - La URL base sale de NUXT_PUBLIC_API_BASE (.env): cambiar entre la API de prueba y el backend real no toca código.
// - Si hay sesión, agrega Authorization: Bearer <token>.
// - Manda las cookies (credentials: 'include') para que viaje la cookie protegida del backend (refreshToken).
// - Si el token de acceso venció (401 TOKEN_EXPIRED), pide uno nuevo una sola vez y repite la llamada.
// - Si la sesión venció de verdad, la borra y manda a Ingresar (y después vuelve a donde estaba).
import type { AuthResponse } from '~/types/models'

/** true cuando la sesión venció (para mostrar "Tu sesión venció" en Ingresar) */
export const useSessionExpired = () => useState('session-expired', () => false)

/** Una sola renovación a la vez: si fallan varias llamadas juntas, esperan la misma */
let refreshing: Promise<boolean> | null = null

/**
 * Pide un token nuevo con la cookie protegida (POST /auth/refresh). Devuelve true si la sesión sigue.
 * Solo corre en el navegador: el servidor de Nuxt no tiene esa cookie.
 */
export function refreshSession(): Promise<boolean> {
  if (!import.meta.client) return Promise.resolve(false)
  if (refreshing) return refreshing
  const session = useSessionStore()
  const expired = useSessionExpired()
  const { apiBase } = useRuntimeConfig().public
  refreshing = $fetch<AuthResponse>('/auth/refresh', { baseURL: apiBase as string, method: 'POST', credentials: 'include' })
    .then((res) => {
      expired.value = false
      session.setSession(res)
      writeSessionCookie(res.accessToken, res.expiresAt)
      writeAuthFlag(true)
      return true
    })
    .catch(() => {
      // Había sesión en este navegador y ya no se pudo renovar: avisar al pedir ingresar
      expired.value = session.isLoggedIn || hasAuthFlag()
      session.clear()
      writeSessionCookie(null)
      writeAuthFlag(expired.value ? 'expired' : false)
      return false
    })
    .finally(() => { refreshing = null })
  return refreshing
}

/** La sesión venció del todo: a Ingresar, con aviso, y que después vuelva a esta página */
function sendToLogin() {
  if (!import.meta.client) return
  const route = useRoute()
  if (route.path === '/login') return
  clearNuxtData()
  navigateTo({ path: '/login', query: { expirada: '1', redirect: route.fullPath } })
}

export function useApi() {
  const config = useRuntimeConfig()
  const session = useSessionStore()

  const base = $fetch.create({
    baseURL: config.public.apiBase as string,
    credentials: 'include',
    onRequest({ options }) {
      if (!session.accessToken) return
      const headers = new Headers(options.headers as HeadersInit | undefined)
      headers.set('Authorization', `Bearer ${session.accessToken}`)
      options.headers = headers
    },
  })

  // readApiError entiende el formato del backend real y el de la API de prueba
  const errorCode = (err: unknown) => readApiError(err).code
  const errorStatus = (err: unknown) => (err as { response?: { status?: number } })?.response?.status

  // Mismo tipo que $fetch.create(): las páginas lo usan igual que antes (api<Tipo>('/ruta', opciones))
  type Api = typeof base
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const call = (request: any, options?: any) => (base as any)(request, options)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const api = (async (request: any, options?: any) => {
    const hadSession = Boolean(session.accessToken)
    try {
      return await call(request, options)
    }
    catch (err) {
      if (errorStatus(err) !== 401 || !hadSession) throw err
      // Token de acceso vencido: renovar y repetir una vez
      if (errorCode(err) === 'TOKEN_EXPIRED' && await refreshSession()) return call(request, options)
      // Sesión vencida o cerrada en otro lado
      session.clear()
      writeSessionCookie(null)
      writeAuthFlag('expired')
      sendToLogin()
      throw err
    }
  }) as unknown as Api
  Object.assign(api, { raw: base.raw, create: base.create })
  return api
}
