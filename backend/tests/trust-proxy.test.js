// Detrás de CloudFront, cada persona debe contar por separado en el límite de intentos
const request = require('supertest')

function loadApp(trustProxy) {
  let app
  jest.isolateModules(() => {
    process.env.TRUST_PROXY = trustProxy
    app = require('../src/app')
  })
  return app
}

afterEach(() => { delete process.env.TRUST_PROXY })

test('sin TRUST_PROXY no confía en X-Forwarded-For (desarrollo)', () => {
  expect(loadApp('').get('trust proxy')).toBe(false)
})

test('con TRUST_PROXY=1, el bloqueo por intentos es por persona y no para todos', async () => {
  const app = loadApp('1')
  expect(app.get('trust proxy')).toBe(1)
  const login = ip => request(app).post('/api/v1/auth/login').set('X-Forwarded-For', ip).send({})

  // Una persona falla 10 veces y la siguiente queda bloqueada
  for (let i = 0; i < 10; i += 1) expect((await login('203.0.113.9')).status).toBe(400)
  expect((await login('203.0.113.9')).status).toBe(429)
  // Otra persona que llega por el mismo CloudFront sigue pudiendo intentar
  expect((await login('198.51.100.7')).status).toBe(400)
})

test('TRUST_PROXY inválido detiene el arranque', () => {
  expect(() => loadApp('mucho')).toThrow('TRUST_PROXY')
})
