const request = require('supertest')
const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')
const { MongoMemoryServer } = require('mongodb-memory-server')
const app = require('../src/app')
const User = require('../src/models/User')
const Session = require('../src/models/Session')
jest.mock('../src/services/email.service', () => ({
  sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
  sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
  sendInvitationEmail: jest.fn().mockResolvedValue(undefined),
  sendPasswordChangedEmail: jest.fn().mockResolvedValue(undefined),
}))

let mongo

beforeAll(async () => {
  process.env.JWT_ACCESS_SECRET = 'test-access-secret'
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret'

  mongo = await MongoMemoryServer.create()
  await mongoose.connect(mongo.getUri())
  await User.init()
  await Session.init()
}, 60000)

afterAll(async () => {
  await mongoose.disconnect()
  if (mongo) await mongo.stop()
})

const userData = {
  firstName: 'Ana',
  lastName1: 'Mora',
  lastName2: 'Rojas',
  username: 'anamora',
  email: 'ana@example.com',
  password: 'TestPassword123',
  phone: '88881234',
  idType: 'cedula',
  idNumber: '123456789',
  birthDate: '2000-01-01',
  province: 'Alajuela',
  canton: 'San Carlos',
  addressLine: 'Ciudad Quesada',
  acceptTerms: true,
}

describe('Authentication endpoints', () => {
  test('Registers a user securely', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send(userData)

    expect(response.status).toBe(201)
    expect(response.body.user.role).toBe('attendee')
    expect(response.body.user.passwordHash).toBeUndefined()

    const user = await User.findOne({
      email: userData.email,
    }).select('+passwordHash')

    expect(user.passwordHash).not.toBe(userData.password)
    expect(await bcrypt.compare(
      userData.password,
      user.passwordHash
    )).toBe(true)
  })

  test('Rejects duplicate registration', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send(userData)

    expect(response.status).toBe(409)
  })

  test('Rejects invalid registration data', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({})

    expect(response.status).toBe(400)
  })

  test('Rejects incorrect credentials', async () => {
    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({
        identifier: userData.email,
        password: 'incorrect',
      })

    expect(response.status).toBe(401)
  })

  test('Allows login before email verification', async () => {
    const response = await request(app)
        .post('/api/v1/auth/login')
        .send({
        identifier: userData.email,
        password: userData.password,
        })

    expect(response.status).toBe(200)
    expect(response.body.user.emailVerified).toBe(false)
    expect(response.body.accessToken).toBeDefined()
    })

  test('Login, profile, refresh and logout work', async () => {
    await User.updateOne(
      { email: userData.email },
      { emailVerified: true }
    )

    const agent = request.agent(app)

    const login = await agent
      .post('/api/v1/auth/login')
      .send({
        identifier: userData.email,
        password: userData.password,
      })

    expect(login.status).toBe(200)
    expect(login.body.accessToken).toBeDefined()
    expect(login.headers['set-cookie'][0]).toContain('HttpOnly')

    const profile = await agent
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)

    expect(profile.status).toBe(200)
    expect(profile.body.email).toBe(userData.email)
    expect(profile.body.passwordHash).toBeUndefined()

    const refresh = await agent
      .post('/api/v1/auth/refresh')

    expect(refresh.status).toBe(200)
    expect(refresh.body.accessToken).toBeDefined()

    const logout = await agent
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${refresh.body.accessToken}`)

    expect(logout.status).toBe(204)

    const denied = await agent
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${refresh.body.accessToken}`)

    expect(denied.status).toBe(401)
  })

  test('Rejects unauthenticated requests', async () => {
    const response = await request(app)
      .get('/api/v1/auth/me')

    expect(response.status).toBe(401)
  })

    test('Revokes the session family when a refresh token is reused', async () => {
    const login = await request(app)
        .post('/api/v1/auth/login')
        .send({
        identifier: userData.email,
        password: userData.password,
        })

    expect(login.status).toBe(200)

    const oldCookie = login.headers['set-cookie'][0].split(';')[0]

    const refresh = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', oldCookie)

    expect(refresh.status).toBe(200)

    const reused = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', oldCookie)

    expect(reused.status).toBe(401)

    const profile = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${refresh.body.accessToken}`)

    expect(profile.status).toBe(401)
    })

    test('Rejects concurrent refresh token reuse', async () => {
    const login = await request(app)
        .post('/api/v1/auth/login')
        .send({
        identifier: userData.email,
        password: userData.password,
        })

    expect(login.status).toBe(200)

    const cookie = login.headers['set-cookie'][0].split(';')[0]

    const responses = await Promise.all([
        request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', cookie),
        request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', cookie),
    ])

    expect(responses.some(r => r.status === 401)).toBe(true)
    expect(responses.every(r => [200, 401].includes(r.status))).toBe(true)

    for (const response of responses) {
        if (response.status === 200) {
        const profile = await request(app)
            .get('/api/v1/auth/me')
            .set('Authorization', `Bearer ${response.body.accessToken}`)

        expect(profile.status).toBe(401)
        }
    }
    })
})