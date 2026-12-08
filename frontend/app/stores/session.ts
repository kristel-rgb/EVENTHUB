import type { AuthResponse, User } from '~/types/models'

// Sesión del usuario (Pinia): usuario, token de acceso y cuándo vence.
// La renovación está en composables/useApi.ts (refreshSession) y plugins/session-refresh.client.ts.
export const useSessionStore = defineStore('session', () => {
  const user = ref<User | null>(null)
  const accessToken = ref<string | null>(null)
  const expiresAt = ref<string | null>(null)

  const isLoggedIn = computed(() => Boolean(user.value && accessToken.value))
  const role = computed(() => user.value?.role ?? null)

  /** ¿El usuario tiene este permiso? Ej.: can('events:create') */
  function can(permission: string) {
    return user.value?.permissions.includes(permission) ?? false
  }

  function setSession(res: AuthResponse) {
    user.value = res.user
    accessToken.value = res.accessToken
    expiresAt.value = res.expiresAt
  }

  function clear() {
    user.value = null
    accessToken.value = null
    expiresAt.value = null
  }

  return { user, accessToken, expiresAt, isLoggedIn, role, can, setSession, clear }
})
