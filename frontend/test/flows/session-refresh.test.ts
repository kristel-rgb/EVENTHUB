// Renovación de la sesión (F08 · API 2.23): el token de acceso dura 15 minutos y se renueva
// con la cookie protegida del backend, sin que la persona lo note.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { registerEndpoint } from '@nuxt/test-utils/runtime'

const API = '/api-test'
const user = { _id: 'u1', username: 'ana', role: 'attendee', permissions: [], firstName: 'Ana', name: 'Ana Mora', profileComplete: true, hasPassword: true }
const later = () => new Date(Date.now() + 15 * 60_000).toISOString()

function loginAs(token: string) {
  const s = useSessionStore()
  s.setSession({ accessToken: token, expiresAt: later(), user: user as never })
  writeAuthFlag(true)
}

afterEach(() => {
  useSessionStore().clear()
  writeAuthFlag(false)
})

describe('renovar la sesión', () => {
  it('si el token venció, pide uno nuevo y repite la llamada (una sola renovación para varias llamadas)', async () => {
    let refreshes = 0
    registerEndpoint(`${API}/auth/refresh`, {
      method: 'POST',
      handler: () => { refreshes++; return { accessToken: 'nuevo', expiresAt: later(), user } },
    })
    registerEndpoint(`${API}/me/tickets`, (e) => {
      const auth = e.headers.get('authorization')
      if (auth !== 'Bearer nuevo') throw createError({ statusCode: 401, data: { code: 'TOKEN_EXPIRED', message: 'El token ha expirado.' } })
      return [{ _id: 't1' }]
    })
    loginAs('viejo')

    const api = useApi()
    const [a, b] = await Promise.all([api('/me/tickets'), api('/me/tickets')])

    expect(a).toEqual([{ _id: 't1' }])
    expect(b).toEqual([{ _id: 't1' }])
    expect(refreshes).toBe(1)
    expect(useSessionStore().accessToken).toBe('nuevo')
  })

  it('si la sesión venció del todo, la borra y manda a Ingresar con aviso', async () => {
    registerEndpoint(`${API}/auth/refresh`, {
      method: 'POST',
      handler: () => { throw createError({ statusCode: 401, data: { code: 'SESSION_EXPIRED', message: 'La sesión ha expirado.' } }) },
    })
    registerEndpoint(`${API}/me/reservations`, () => {
      throw createError({ statusCode: 401, data: { code: 'TOKEN_EXPIRED', message: 'El token ha expirado.' } })
    })
    await useRouter().push('/privacidad')
    loginAs('viejo')

    await expect(useApi()('/me/reservations')).rejects.toBeTruthy()

    expect(useSessionStore().isLoggedIn).toBe(false)
    expect(hasAuthFlag()).toBe(false)
    expect(hasExpiredFlag()).toBe(true)
    await vi.waitFor(() => expect(useRouter().currentRoute.value.path).toBe('/login'))
    expect(useRouter().currentRoute.value.query).toMatchObject({ expirada: '1', redirect: '/privacidad' })
  })

  it('un error que no es de sesión no la toca', async () => {
    registerEndpoint(`${API}/events/x/reservations`, {
      method: 'POST',
      handler: () => { throw createError({ statusCode: 409, data: { code: 'NOT_ENOUGH_SPOTS', message: 'Solo quedan 2.' } }) },
    })
    loginAs('bueno')
    await expect(useApi()('/events/x/reservations', { method: 'POST', body: {} })).rejects.toBeTruthy()
    expect(useSessionStore().isLoggedIn).toBe(true)
  })

  it('refreshSession sin marca de sesión no se usa al recargar, y con marca recupera la sesión', async () => {
    registerEndpoint(`${API}/auth/refresh`, { method: 'POST', handler: () => ({ accessToken: 'recuperado', expiresAt: later(), user }) })
    expect(hasAuthFlag()).toBe(false)
    expect(await refreshSession()).toBe(true)
    expect(useSessionStore().user?.username).toBe('ana')
    expect(hasAuthFlag()).toBe(true)
  })
})
