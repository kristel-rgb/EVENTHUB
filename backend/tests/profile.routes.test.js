const request = require('supertest')
const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')
const { MongoMemoryServer } = require('mongodb-memory-server')
const app = require('../src/app')
const User = require('../src/models/User')
const Session = require('../src/models/Session')
const emailService = require('../src/services/email.service')

jest.mock('../src/services/email.service', () => ({
  sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
  sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
  sendInvitationEmail: jest.fn().mockResolvedValue(undefined),
  sendPasswordChangedEmail: jest.fn().mockResolvedValue(undefined),
}))

let mongo
let user
let token

const password = 'TestPassword123'
const newPassword = 'NewPassword456!'

const profile = {
  firstName: 'Ana',
  lastName1: 'Mora',
  lastName2: 'Rojas',
  phone: '88881234',
  birthDate: '2000-01-01',
  address: {
    province: 'Alajuela',
    canton: 'San Carlos',
    line: 'Ciudad Quesada',
  },
}

async function login(value = password) {
  return request(app)
    .post('/api/v1/auth/login')
    .send({
      identifier: 'profiletest',
      password: value,
    })
}

beforeAll(async () => {
  process.env.JWT_ACCESS_SECRET = 'test-access-secret'
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret'

  mongo = await MongoMemoryServer.create()
  await mongoose.connect(mongo.getUri())
  await User.init()
  await Session.init()
}, 60000)

beforeEach(async () => {
  await Session.deleteMany({})
  await User.deleteMany({})
  jest.clearAllMocks()

  user = await User.create({
    ...profile,
    name: 'Ana Mora',
    username: 'profiletest',
    email: 'profile@example.com',
    idType: 'cedula',
    idNumber: '123456789',
    passwordHash: await bcrypt.hash(password, 10),
    role: 'attendee',
    status: 'active',
    emailVerified: true,
  })

  const response = await login()
  expect(response.status).toBe(200)
  token = response.body.accessToken
})

afterAll(async () => {
  await mongoose.disconnect()
  if (mongo) await mongo.stop()
})

describe('Profile endpoints', () => {
  test('Rejects unauthenticated profile updates', async () => {
    const response = await request(app)
      .patch('/api/v1/me')
      .send(profile)

    expect(response.status).toBe(401)
  })

  test('Updates personal information', async () => {
    const response = await request(app)
      .patch('/api/v1/me')
      .set('Authorization', `Bearer ${token}`)
      .send({
        ...profile,
        firstName: 'Maria',
      })

    expect(response.status).toBe(200)
    expect(response.body.firstName).toBe('Maria')
    expect(response.body.name).toBe('Maria Mora Rojas')
    expect(response.body.passwordHash).toBeUndefined()
  })

  test('Protects restricted account fields', async () => {
    const response = await request(app)
      .patch('/api/v1/me')
      .set('Authorization', `Bearer ${token}`)
      .send({
        ...profile,
        role: 'admin',
        username: 'changeduser',
        email: 'changed@example.com',
        idNumber: '999999999',
      })

    expect(response.status).toBe(200)
    expect(response.body.role).toBe('attendee')
    expect(response.body.username).toBe('profiletest')
    expect(response.body.email).toBe('profile@example.com')
    expect(response.body.idNumber).toBe('123456789')
  })

  test('Rejects invalid profile information', async () => {
    const response = await request(app)
      .patch('/api/v1/me')
      .set('Authorization', `Bearer ${token}`)
      .send({
        ...profile,
        phone: '123',
        birthDate: '2020-01-01',
      })

    expect(response.status).toBe(400)
  })

  test('Rejects incorrect current password', async () => {
    const response = await request(app)
      .post('/api/v1/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({
        currentPassword: 'Incorrect123',
        newPassword,
      })

    expect(response.status).toBe(400)
    expect(response.body.code).toBe('WRONG_PASSWORD')
  })

  test('Rejects weak passwords', async () => {
    const response = await request(app)
      .post('/api/v1/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({
        currentPassword: password,
        newPassword: '123',
      })

    expect(response.status).toBe(400)
  })

  test('Changes password securely and revokes other sessions', async () => {
    const secondLogin = await login()
    expect(secondLogin.status).toBe(200)

    const response = await request(app)
      .post('/api/v1/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({
        currentPassword: password,
        newPassword,
      })

    expect(response.status).toBe(200)
    expect(response.body.closedSessions).toBe(1)

    const updatedUser = await User.findById(user._id)
      .select('+passwordHash')

    expect(updatedUser.passwordHash).not.toBe(newPassword)
    expect(await bcrypt.compare(
      newPassword,
      updatedUser.passwordHash
    )).toBe(true)

    const revoked = await request(app)
      .get('/api/v1/auth/me')
      .set(
        'Authorization',
        `Bearer ${secondLogin.body.accessToken}`
      )

    expect(revoked.status).toBe(401)

    const current = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)

    expect(current.status).toBe(200)
    expect((await login(newPassword)).status).toBe(200)
    expect((await login(password)).status).toBe(401)

    expect(
      emailService.sendPasswordChangedEmail
    ).toHaveBeenCalledTimes(1)
  })
})