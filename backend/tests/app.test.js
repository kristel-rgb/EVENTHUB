const express = require('express')
const request = require('supertest')
const app = require('../src/app')
const { authenticate, authorize } = require('../src/middlewares/auth')
const errorHandler = require('../src/middlewares/error-handler')

describe('esqueleto de la API', () => {
  test('responde en el endpoint de salud bajo /api/v1', async () => {
    const response = await request(app).get('/api/v1/health')

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ status: 'ok' })
    expect(response.headers['x-content-type-options']).toBe('nosniff')
  })

  test('permite CORS con credenciales desde el origen configurado', async () => {
    const response = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:3000')

    expect(response.status).toBe(200)
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:3000')
    expect(response.headers['access-control-allow-credentials']).toBe('true')
  })

  test('usa el formato centralizado para rutas inexistentes', async () => {
    const response = await request(app).get('/api/v1/no-existe')

    expect(response.status).toBe(404)
    expect(response.body).toEqual({
      code: 'NOT_FOUND',
      message: 'No se encontró la ruta solicitada.',
      details: null,
    })
  })

  test('permite al middleware de prueba entregar req.user y revisar permisos', async () => {
    const testApp = express()
    testApp.get(
      '/privado',
      authenticate,
      authorize('events:read:own'),
      (req, res) => res.json({ user: req.user }),
    )
    testApp.use(errorHandler)

    const response = await request(testApp)
      .get('/privado')
      .set('x-test-user-id', 'persona-de-prueba')
      .set('x-test-user-role', 'organizer')
      .set('x-test-user-permissions', 'events:read:own,events:update:own')

    expect(response.status).toBe(200)
    expect(response.body.user).toEqual({
      _id: 'persona-de-prueba',
      role: 'organizer',
      permissions: ['events:read:own', 'events:update:own'],
    })
  })

  test('rechaza solicitudes privadas sin identidad simulada', async () => {
    const testApp = express()
    testApp.get('/privado', authenticate, (req, res) => res.sendStatus(204))
    testApp.use(errorHandler)

    const response = await request(testApp).get('/privado')

    expect(response.status).toBe(401)
    expect(response.body.code).toBe('UNAUTHORIZED')
    expect(response.body).toHaveProperty('details', null)
  })

  test('rechaza una identidad simulada sin el permiso requerido', async () => {
    const testApp = express()
    testApp.get('/privado', authenticate, authorize('events:create'), (req, res) => res.sendStatus(204))
    testApp.use(errorHandler)

    const response = await request(testApp)
      .get('/privado')
      .set('x-test-user-id', 'persona-de-prueba')
      .set('x-test-user-role', 'attendee')
      .set('x-test-user-permissions', 'reservations:create')

    expect(response.status).toBe(403)
    expect(response.body.code).toBe('FORBIDDEN')
  })

  test('ignora headers de prueba fuera del entorno test', async () => {
    const testApp = express()
    testApp.get('/privado', authenticate, (req, res) => res.sendStatus(204))
    testApp.use(errorHandler)
    const previousEnvironment = process.env.NODE_ENV
    process.env.NODE_ENV = 'development'

    let response
    try {
      response = await request(testApp)
        .get('/privado')
        .set('x-test-user-id', 'persona-de-prueba')
        .set('x-test-user-role', 'admin')
        .set('x-test-user-permissions', 'users:read')
    } finally {
      process.env.NODE_ENV = previousEnvironment
    }

    expect(response.status).toBe(401)
    expect(response.body.code).toBe('UNAUTHORIZED')
  })
})
