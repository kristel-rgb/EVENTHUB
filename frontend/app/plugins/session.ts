// Recupera la sesión al abrir o recargar la página.
// En el servidor: si hay cookie con token, pide el perfil a GET /auth/me, así la página pública
// llega ya con el menú correcto. En el navegador: si el token venció pero la persona había
// ingresado (marca eh_auth), pide uno nuevo con la cookie protegida del backend (POST /auth/refresh).
// Las páginas privadas se arman en el navegador (routeRules en nuxt.config.ts) para que esto
// pase ANTES de revisar si la persona puede entrar.
import type { User } from '~/types/models'

export default defineNuxtPlugin(async () => {
  const session = useSessionStore()
  const token = useCookie<string | null>(SESSION_COOKIE, sessionCookieOptions())

  if (!session.user && token.value) {
    session.accessToken = token.value
    try {
      session.user = await $fetch<User>('/auth/me', {
        baseURL: useRuntimeConfig().public.apiBase as string,
        headers: { Authorization: `Bearer ${token.value}` },
      })
    }
    catch {
      // Token vencido o inválido: se borra (en el navegador se intenta renovar abajo)
      session.clear()
      token.value = null
    }
  }

  if (import.meta.client && !session.user) {
    if (hasAuthFlag()) await refreshSession()
    // La sesión venció hace poco: Ingresar lo va a explicar (una sola vez)
    else if (hasExpiredFlag()) {
      useSessionExpired().value = true
      writeAuthFlag(false)
    }
  }
})
