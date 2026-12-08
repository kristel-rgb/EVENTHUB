// Renueva el token un minuto antes de que venza, mientras la página esté abierta.
// Así la persona no queda desconectada a los 15 minutos (duración del token del backend).
const EARLY_MS = 60_000
const MIN_WAIT_MS = 5_000

export default defineNuxtPlugin(() => {
  const session = useSessionStore()
  let timer: ReturnType<typeof setTimeout> | null = null

  watch(() => session.expiresAt, (expiresAt) => {
    if (timer) clearTimeout(timer)
    timer = null
    if (!expiresAt || !session.isLoggedIn) return
    const wait = Math.max(new Date(expiresAt).getTime() - Date.now() - EARLY_MS, MIN_WAIT_MS)
    timer = setTimeout(async () => {
      // Si ya no se pudo renovar y la página actual es privada, se manda a Ingresar con el aviso
      if (!(await refreshSession())) {
        const route = useRoute()
        if (route.meta.auth || route.meta.panel) {
          useSessionExpired().value = false
          clearNuxtData()
          navigateTo({ path: '/login', query: { expirada: '1', redirect: route.fullPath } })
        }
      }
    }, wait)
  }, { immediate: true })
})
