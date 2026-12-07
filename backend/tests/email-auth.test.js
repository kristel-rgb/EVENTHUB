jest.mock('../src/services/email.service', () => ({
  sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
  sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
  sendInvitationEmail: jest.fn().mockResolvedValue(undefined),
  sendPasswordChangedEmail: jest.fn().mockResolvedValue(undefined),
}))

const request = require('supertest')
const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')
const { MongoMemoryServer } = require('mongodb-memory-server')

const app = require('../src/app')
const User = require('../src/models/User')
const EmailToken = require('../src/models/EmailToken')
const tokenService = require('../src/services/email-token.service')
const emailService = require('../src/services/email.service')
const { hashToken } = require('../src/utils/auth-tokens')

let mongo
let user

beforeAll(async () => {
  process.env.JWT_ACCESS_SECRET = 'test-access-secret'
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret'

  mongo = await MongoMemoryServer.create()
  await mongoose.connect(mongo.getUri())

  await User.init()
  await EmailToken.init()

  user = await User.create({
    name: 'Ana Mora',
    firstName: 'Ana',
    lastName1: 'Mora',
    username: 'anamora',
    email: 'ana@example.com',
    passwordHash: await bcrypt.hash('Password123', 12),
    role: 'attendee',
    emailVerified: false,
  })
}, 60000)

afterAll(async () => {
  await mongoose.disconnect()
  if (mongo) await mongo.stop()
})

test('Stores the token as a hash', async () => {
  const token = await tokenService.createToken(user._id, 'verify')

  const record = await EmailToken.findOne({
    user: user._id,
    tokenHash: hashToken(token),
  }).select('+tokenHash')

  expect(record).not.toBeNull()
  expect(record.tokenHash).not.toBe(token)
})

test('Invalidates previous verification tokens', async () => {
  const oldToken = await tokenService.createToken(user._id, 'verify')

  await tokenService.createToken(user._id, 'verify')

  const response = await request(app)
    .post('/api/v1/auth/verify-email')
    .send({ token: oldToken })

  expect(response.status).toBe(400)
  expect(response.body.code).toBe('TOKEN_USED')
})

test('Rejects expired tokens', async () => {
  const token = await tokenService.createToken(user._id, 'verify')

  await EmailToken.updateOne(
    { tokenHash: hashToken(token) },
    { expiresAt: new Date(Date.now() - 1000) }
  )

  const response = await request(app)
    .post('/api/v1/auth/verify-email')
    .send({ token })

  expect(response.status).toBe(400)
  expect(['TOKEN_EXPIRED', 'TOKEN_INVALID']).toContain(response.body.code)
})

test('Verifies the email successfully', async () => {
  const token = await tokenService.createToken(user._id, 'verify')

  const response = await request(app)
    .post('/api/v1/auth/verify-email')
    .send({ token })

  expect(response.status).toBe(200)

  const updatedUser = await User.findById(user._id)

  expect(updatedUser.emailVerified).toBe(true)
})

test('Prevents using the same token twice', async () => {
  const token = await tokenService.createToken(user._id, 'verify')

  await request(app)
    .post('/api/v1/auth/verify-email')
    .send({ token })

  const response = await request(app)
    .post('/api/v1/auth/verify-email')
    .send({ token })

  expect(response.status).toBe(400)
  expect(response.body.code).toBe('TOKEN_USED')
})

test('Requests password recovery', async () => {
  const response = await request(app)
    .post('/api/v1/auth/forgot-password')
    .send({ email: user.email })

  expect(response.status).toBe(204)
  expect(emailService.sendPasswordResetEmail).toHaveBeenCalled()
})

test('Does not reveal nonexistent accounts', async () => {
  const response = await request(app)
    .post('/api/v1/auth/forgot-password')
    .send({ email: 'unknown@example.com' })

  expect(response.status).toBe(204)
})

test('Resets the password successfully', async () => {
  const token = await tokenService.createToken(user._id, 'reset')

  const response = await request(app)
    .post('/api/v1/auth/reset-password')
    .send({
      token,
      password: 'NewPassword123',
    })

  expect(response.status).toBe(200)

  const updatedUser = await User.findById(user._id)
    .select('+passwordHash')

  const validPassword = await bcrypt.compare(
    'NewPassword123',
    updatedUser.passwordHash
  )

  expect(validPassword).toBe(true)
  expect(emailService.sendPasswordChangedEmail).toHaveBeenCalled()
})

test('Checks a password reset token', async () => {
  const token = await tokenService.createToken(user._id, 'reset')

  const response = await request(app)
    .get('/api/v1/auth/reset-password/check')
    .query({ token })

  expect(response.status).toBe(200)
  expect(response.body.kind).toBe('reset')
  expect(response.body.username).toBe(user.username)
})

test('Resends the verification email', async () => {
  await User.updateOne(
    { _id: user._id },
    { emailVerified: false }
  )

  const response = await request(app)
    .post('/api/v1/auth/resend-verification')
    .send({ email: user.email })

  expect(response.status).toBe(204)
  expect(emailService.sendVerificationEmail).toHaveBeenCalled()
})

test('Limits password recovery requests', async () => {
  await request(app)
    .post('/api/v1/auth/forgot-password')
    .send({ email: user.email })

  const response = await request(app)
    .post('/api/v1/auth/forgot-password')
    .send({ email: user.email })

  expect(response.status).toBe(429)
})

test('Accepts an invitation token', async () => {
  const token = await tokenService.createToken(user._id, 'invite')

  const response = await request(app)
    .post('/api/v1/auth/reset-password')
    .send({
      token,
      password: 'Invitation123',
    })

  expect(response.status).toBe(200)
  expect(response.body.kind).toBe('invite')

  const updatedUser = await User.findById(user._id)

  expect(updatedUser.emailVerified).toBe(true)
})

test('Revokes sessions after changing the password', async () => {
  const login = await request(app)
    .post('/api/v1/auth/login')
    .send({
      identifier: user.email,
      password: 'Invitation123',
    })

  expect(login.status).toBe(200)

  const token = await tokenService.createToken(user._id, 'reset')

  const reset = await request(app)
    .post('/api/v1/auth/reset-password')
    .send({
      token,
      password: 'FinalPassword123',
    })

  expect(reset.status).toBe(200)

  const response = await request(app)
    .get('/api/v1/auth/me')
    .set('Authorization', `Bearer ${login.body.accessToken}`)

  expect(response.status).toBe(401)
})

test('Resends verification from an authenticated session', async () => {
  await User.updateOne(
    { _id: user._id },
    { emailVerified: false }
  )

  emailService.sendVerificationEmail.mockClear()

  const login = await request(app)
    .post('/api/v1/auth/login')
    .send({
      identifier: user.email,
      password: 'FinalPassword123',
    })

  expect(login.status).toBe(200)

  const response = await request(app)
    .post('/api/v1/auth/resend-verification')
    .set('Authorization', `Bearer ${login.body.accessToken}`)

  expect(response.status).toBe(204)
  expect(emailService.sendVerificationEmail).toHaveBeenCalled()
})