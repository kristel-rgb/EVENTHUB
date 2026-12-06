const request = require('supertest')
const app = require('../src/app')

test('Hides Express information', async () => {
  const response = await request(app)
    .get('/api/v1/health')

  expect(response.headers['x-powered-by']).toBeUndefined()
})

test('Includes security headers', async () => {
  const response = await request(app)
    .get('/api/v1/health')

  expect(response.headers['x-content-type-options']).toBe('nosniff')
  expect(response.headers['x-frame-options']).toBeDefined()
})

test('Rejects invalid JSON', async () => {
  const response = await request(app)
    .post('/api/v1/auth/login')
    .set('Content-Type', 'application/json')
    .send('{invalid}')

  expect(response.status).toBe(400)
  expect(response.body.code).toBe('INVALID_JSON')
})

test('Handles nonexistent routes', async () => {
  const response = await request(app)
    .get('/api/v1/unknown-route')

  expect(response.status).toBe(404)
  expect(response.body.code).toBe('NOT_FOUND')
})

test('Rejects unauthorized origins', async () => {
  const response = await request(app)
    .get('/api/v1/health')
    .set('Origin', 'https://unauthorized.example.com')

  expect(response.status).toBe(403)
  expect(response.body.code).toBe('FORBIDDEN')
})

test('Allows requests without an origin', async () => {
  const response = await request(app)
    .get('/api/v1/health')

  expect(response.status).toBe(200)
})