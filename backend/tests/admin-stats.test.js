const request = require('supertest')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
const app = require('../src/app')
const User = require('../src/models/User')
const Event = require('../src/models/Event')

let mongo
let organizer

const headers = {
  'x-test-user-id': String(new mongoose.Types.ObjectId()),
  'x-test-user-role': 'admin',
  'x-test-user-permissions': 'stats:read:all',
}

beforeAll(async () => {
  mongo = await MongoMemoryServer.create()
  await mongoose.connect(mongo.getUri())

  organizer = await User.create({
    name: 'Eventos San Carlos',
    firstName: 'Ana',
    lastName1: 'Mora',
    username: 'eventossc',
    email: 'eventos@example.com',
    role: 'organizer',
    accountType: 'organization',
    organizationName: 'Eventos San Carlos',
    emailVerified: true,
  })

  await Event.create({
    name: 'Evento de prueba',
    organizer: organizer._id,
    status: 'draft',
  })
}, 60000)

afterAll(async () => {
  await mongoose.disconnect()
  if (mongo) await mongo.stop()
})

test('Rejects unauthenticated users', async () => {
  const response = await request(app)
    .get('/api/v1/admin/stats')

  expect(response.status).toBe(401)
})

test('Returns general statistics', async () => {
  const response = await request(app)
    .get('/api/v1/admin/stats')
    .set(headers)

  expect(response.status).toBe(200)
  expect(response.body.period).toBe(30)
  expect(response.body.kpis.users.value).toBe(1)
  expect(response.body.accounts.organization).toBe(1)
  expect(response.body.events.draft).toBe(1)
  expect(response.body.sales.current).toHaveLength(6)
})

test('Supports a seven-day period', async () => {
  const response = await request(app)
    .get('/api/v1/admin/stats')
    .set(headers)
    .query({ period: 7 })

  expect(response.status).toBe(200)
  expect(response.body.period).toBe(7)
  expect(response.body.sales.current).toHaveLength(7)
})

test('Supports a ninety-day period', async () => {
  const response = await request(app)
    .get('/api/v1/admin/stats')
    .set(headers)
    .query({ period: 90 })

  expect(response.status).toBe(200)
  expect(response.body.period).toBe(90)
})

test('Rejects invalid periods', async () => {
  const response = await request(app)
    .get('/api/v1/admin/stats')
    .set(headers)
    .query({ period: 15 })

  expect(response.status).toBe(400)
})

test('Lists registered organizers', async () => {
  const response = await request(app)
    .get('/api/v1/admin/organizers')
    .set(headers)

  expect(response.status).toBe(200)
  expect(response.body).toHaveLength(1)
  expect(response.body[0].name).toBe('Eventos San Carlos')
  expect(response.body[0].kind).toBe('organization')
  expect(response.body[0].events).toBe(1)
})

test('Rejects organizers accessing admin statistics', async () => {
  const response = await request(app)
    .get('/api/v1/admin/stats')
    .set('x-test-user-id', String(organizer._id))
    .set('x-test-user-role', 'organizer')

  expect(response.status).toBe(403)
})

test('Calculates ticket sales and revenue', async () => {
  const Reservation = require('../src/models/Reservation')

  const event = await Event.findOne({
    organizer: organizer._id,
  })

  await Reservation.create({
    event: event._id,
    user: organizer._id,
    quantity: 2,
    ticketType: new mongoose.Types.ObjectId(),
    ticketTypeName: 'General',
    unitPrice: 5000,
    total: 10000,
    status: 'confirmed',
    paymentStatus: 'paid',
  })

  const response = await request(app)
    .get('/api/v1/admin/stats')
    .set(headers)

  expect(response.status).toBe(200)
  expect(response.body.kpis.tickets.value).toBe(2)
  expect(response.body.kpis.revenue.value).toBe(10000)
  expect(response.body.topEvents[0].revenue).toBe(10000)
  expect(response.body.topOrganizations[0].tickets).toBe(2)
})