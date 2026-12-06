const request = require('supertest')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
const app = require('../src/app')
const User = require('../src/models/User')
const GoogleLoginCode = require('../src/models/GoogleLoginCode')
const {
  generateRandomToken,
  hashToken,
} = require('../src/utils/auth-tokens')

let mongo
let user

beforeAll(async () => {
  process.env.JWT_ACCESS_SECRET = 'test-access-secret'
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret'

  mongo = await MongoMemoryServer.create()
  await mongoose.connect(mongo.getUri())

  user = await User.create({
    name: 'Ana Mora',
    firstName: 'Ana',
    lastName1: 'Mora',
    username: 'anagoogle',
    email: 'google@example.com',
    googleId: 'google-test-id',
    role: 'attendee',
    emailVerified: true,
    passwordHash: '',
  })
}, 60000)

afterAll(async () => {
  await mongoose.disconnect()
  if (mongo) await mongo.stop()
})

async function createCode(expiration = 60000) {
  const code = generateRandomToken()

  await GoogleLoginCode.create({
    user: user._id,
    codeHash: hashToken(code),
    isNewUser: true,
    expiresAt: new Date(Date.now() + expiration),
  })

  return code
}

describe('Google authentication', () => {
  test('Exchanges a valid Google login code', async () => {
    const code = await createCode()

    const response = await request(app)
      .post('/api/v1/auth/google/exchange')
      .send({ code })

    expect(response.status).toBe(200)
    expect(response.body.accessToken).toBeDefined()
    expect(response.body.isNew).toBe(true)
    expect(response.body.user.profileComplete).toBe(false)
    expect(response.body.user.hasPassword).toBe(false)
  })

  test('Rejects invalid codes', async () => {
    const response = await request(app)
      .post('/api/v1/auth/google/exchange')
      .send({ code: 'invalid-code' })

    expect(response.status).toBe(400)
  })

  test('Rejects expired codes', async () => {
    const code = await createCode(-60000)

    const response = await request(app)
      .post('/api/v1/auth/google/exchange')
      .send({ code })

    expect(response.status).toBe(400)
  })

  test('Rejects reused codes', async () => {
    const code = await createCode()

    const first = await request(app)
      .post('/api/v1/auth/google/exchange')
      .send({ code })

    expect(first.status).toBe(200)

    const second = await request(app)
      .post('/api/v1/auth/google/exchange')
      .send({ code })

    expect(second.status).toBe(400)
  })

  test('Completes the Google user profile', async () => {
    const code = await createCode()

    const login = await request(app)
      .post('/api/v1/auth/google/exchange')
      .send({ code })

    expect(login.status).toBe(200)

    const response = await request(app)
      .post('/api/v1/me/complete-profile')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .send({
        firstName: 'Ana',
        lastName1: 'Mora',
        username: 'anagoogle',
        phone: '88881234',
        idType: 'cedula',
        idNumber: '123456789',
        birthDate: '2000-01-01',
        province: 'Alajuela',
        canton: 'San Carlos',
        addressLine: 'Ciudad Quesada',
        acceptTerms: true,
      })

    expect(response.status).toBe(200)
    expect(response.body.profileComplete).toBe(true)
  })

  test('Rejects profile updates without authentication', async () => {
    const response = await request(app)
      .post('/api/v1/me/complete-profile')
      .send({})

    expect(response.status).toBe(401)
  })
})