jest.mock('../src/services/email.service', () => ({
  sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
  sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
  sendInvitationEmail: jest.fn().mockResolvedValue(undefined),
  sendPasswordChangedEmail: jest.fn().mockResolvedValue(undefined),
}))

const request = require('supertest')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
const app = require('../src/app')
const User = require('../src/models/User')
const AuditLog = require('../src/models/AuditLog')
const emailService = require('../src/services/email.service')

let mongo
let admin
let createdUserId
let headers

beforeAll(async () => {
  mongo = await MongoMemoryServer.create()
  await mongoose.connect(mongo.getUri())
  await User.init()

  admin = await User.create({
    name: 'Administrador',
    firstName: 'Admin',
    lastName1: 'EventHub',
    username: 'admin',
    email: 'admin@example.com',
    role: 'admin',
    emailVerified: true,
  })

  headers = {
    'x-test-user-id': String(admin._id),
    'x-test-user-role': 'admin',
    'x-test-user-permissions': 'users:read,users:update',
  }
}, 60000)

afterAll(async () => {
  await mongoose.disconnect()
  if (mongo) await mongo.stop()
})

const accountData = {
  kind: 'organization',
  organizationName: 'Eventos San Carlos',
  firstName: 'Ana',
  lastName1: 'Mora',
  username: 'anamora',
  email: 'ana@example.com',
  phone: '88881234',
}

test('Rejects unauthenticated users', async () => {
  const response = await request(app)
    .get('/api/v1/admin/users')

  expect(response.status).toBe(401)
})

test('Rejects attendees', async () => {
  const response = await request(app)
    .get('/api/v1/admin/users')
    .set('x-test-user-id', String(admin._id))
    .set('x-test-user-role', 'attendee')

  expect(response.status).toBe(403)
})

test('Creates an account and sends an invitation', async () => {
  const response = await request(app)
    .post('/api/v1/admin/users')
    .set(headers)
    .send(accountData)

  expect(response.status).toBe(201)
  expect(response.body.user.kind).toBe('organization')
  expect(response.body.user.status).toBe('invited')
  expect(emailService.sendInvitationEmail).toHaveBeenCalled()

  createdUserId = response.body.user._id
})

test('Rejects duplicate accounts', async () => {
  const response = await request(app)
    .post('/api/v1/admin/users')
    .set(headers)
    .send(accountData)

  expect(response.status).toBe(400)
})

test('Lists accounts with masked emails', async () => {
  const response = await request(app)
    .get('/api/v1/admin/users')
    .set(headers)
    .query({ kind: 'organization' })

  expect(response.status).toBe(200)
  expect(response.body.total).toBe(1)
  expect(response.body.items[0].email).not.toBe(accountData.email)
})

test('Returns account details', async () => {
  const response = await request(app)
    .get(`/api/v1/admin/users/${createdUserId}`)
    .set(headers)

  expect(response.status).toBe(200)
  expect(response.body.email).toBe(accountData.email)
  expect(response.body.stats).toBeDefined()
})

test('Updates an account status', async () => {
  const response = await request(app)
    .patch(`/api/v1/admin/users/${createdUserId}`)
    .set(headers)
    .send({ status: 'disabled' })

  expect(response.status).toBe(200)
  expect(response.body.user.status).toBe('disabled')
})

test('Prevents administrators from modifying themselves', async () => {
  const response = await request(app)
    .patch(`/api/v1/admin/users/${admin._id}`)
    .set(headers)
    .send({ status: 'disabled' })

  expect(response.status).toBe(409)
})

test('Returns the permissions catalog', async () => {
  const response = await request(app)
    .get('/api/v1/admin/permissions')
    .set(headers)

  expect(response.status).toBe(200)
  expect(response.body.groups.length).toBeGreaterThan(0)
  expect(response.body.defaults.admin).toContain('users:read')
})

test('Records administrative actions', async () => {
  const logs = await AuditLog.find({
    actor: admin._id,
  })

  expect(logs.length).toBeGreaterThanOrEqual(2)
})