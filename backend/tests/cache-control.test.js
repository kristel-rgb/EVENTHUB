// Las respuestas de la API no se guardan en caché (CloudFront podría entregarlas a otra persona)
const request = require('supertest')
const app = require('../src/app')

test('las respuestas de /api/v1 llevan Cache-Control: no-store', async () => {
  const health = await request(app).get('/api/v1/health')
  expect(health.status).toBe(200)
  expect(health.headers['cache-control']).toBe('no-store')
})

test('también los errores de la API (por ejemplo 401) llevan no-store', async () => {
  const me = await request(app).get('/api/v1/auth/me')
  expect(me.status).toBe(401)
  expect(me.headers['cache-control']).toBe('no-store')
})
