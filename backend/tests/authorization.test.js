const express = require('express')
const request = require('supertest')
const { authenticate, authorizeRole } = require('../src/middlewares/auth')
const errorHandler = require('../src/middlewares/error-handler')

const app = express()

app.get(
  '/admin',
  authenticate,
  authorizeRole('admin'),
  (req, res) => res.sendStatus(200)
)

app.use(errorHandler)

test('Allows administrators', async () => {
  const response = await request(app)
    .get('/admin')
    .set('x-test-user-id', '123')
    .set('x-test-user-role', 'admin')

  expect(response.status).toBe(200)
})

test('Rejects attendees', async () => {
  const response = await request(app)
    .get('/admin')
    .set('x-test-user-id', '123')
    .set('x-test-user-role', 'attendee')

  expect(response.status).toBe(403)
})

test('Rejects organizers', async () => {
  const response = await request(app)
    .get('/admin')
    .set('x-test-user-id', '123')
    .set('x-test-user-role', 'organizer')

  expect(response.status).toBe(403)
})

test('Rejects unauthenticated users', async () => {
  const response = await request(app).get('/admin')

  expect(response.status).toBe(401)
})