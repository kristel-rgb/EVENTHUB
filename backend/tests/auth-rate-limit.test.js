const express = require('express')
const request = require('supertest')
const { authLimiter } = require('../src/middlewares/auth-rate-limit')

const app = express()

app.post('/login', authLimiter, (req, res) => {
  res.status(401).json({
    code: 'INVALID_CREDENTIALS',
  })
})

test('Blocks excessive login attempts', async () => {
  for (let i = 0; i < 10; i++) {
    const response = await request(app).post('/login')

    expect(response.status).toBe(401)
  }

  const response = await request(app).post('/login')

  expect(response.status).toBe(429)
  expect(response.body.code).toBe('TOO_MANY_REQUESTS')
})