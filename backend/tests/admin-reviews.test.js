const request = require('supertest')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
const app = require('../src/app')
const Review = require('../src/models/Review')
const Event = require('../src/models/Event')
const User = require('../src/models/User')

let mongo
let event
let review
let headers

beforeAll(async () => {
  mongo = await MongoMemoryServer.create()
  await mongoose.connect(mongo.getUri())

  const admin = await User.create({
    name: 'Administrador EventHub',
    firstName: 'Administrador',
    username: 'admin',
    email: 'admin@example.com',
    role: 'admin',
  })

  const author = await User.create({
    name: 'Ana Mora',
    firstName: 'Ana',
    lastName1: 'Mora',
    username: 'anamora',
    email: 'ana@example.com',
  })

  event = await Event.create({
    name: 'Concierto Nacional',
    organizer: admin._id,
    status: 'draft',
    ratingAvg: 2,
    ratingCount: 1,
  })

  review = await Review.create({
    event: event._id,
    user: author._id,
    rating: 2,
    comment: 'Visiten http://example.com',
  })

  headers = {
    'x-test-user-id': String(admin._id),
    'x-test-user-role': 'admin',
    'x-test-user-permissions': 'reviews:moderate',
  }
}, 60000)

afterAll(async () => {
  await mongoose.disconnect()
  if (mongo) await mongo.stop()
})

test('Rejects unauthenticated users', async () => {
  const response = await request(app)
    .get('/api/v1/admin/reviews')

  expect(response.status).toBe(401)
})

test('Lists flagged reviews', async () => {
  const response = await request(app)
    .get('/api/v1/admin/reviews')
    .set(headers)

  expect(response.status).toBe(200)
  expect(response.body.total).toBe(1)
  expect(response.body.items[0].flagged).toBe(true)
})

test('Requires a reason to hide a review', async () => {
  const response = await request(app)
    .patch(`/api/v1/admin/reviews/${review._id}`)
    .set(headers)
    .send({ hidden: true })

  expect(response.status).toBe(400)
})

test('Hides a review', async () => {
  const response = await request(app)
    .patch(`/api/v1/admin/reviews/${review._id}`)
    .set(headers)
    .send({
      hidden: true,
      reason: 'Contiene enlaces no permitidos',
    })

  expect(response.status).toBe(200)
  expect(response.body.hidden).toBe(true)
})

test('Recalculates event ratings', async () => {
  const updatedEvent = await Event.findById(event._id)

  expect(updatedEvent.ratingCount).toBe(0)
  expect(updatedEvent.ratingAvg).toBe(0)
})

test('Lists hidden reviews', async () => {
  const response = await request(app)
    .get('/api/v1/admin/reviews')
    .set(headers)
    .query({ status: 'hidden' })

  expect(response.status).toBe(200)
  expect(response.body.total).toBe(1)
})

test('Restores a hidden review', async () => {
  const response = await request(app)
    .patch(`/api/v1/admin/reviews/${review._id}`)
    .set(headers)
    .send({ hidden: false })

  expect(response.status).toBe(200)
  expect(response.body.hidden).toBe(false)
  expect(response.body.hiddenReason).toBeNull()

  const updatedEvent = await Event.findById(event._id)

  expect(updatedEvent.ratingCount).toBe(1)
  expect(updatedEvent.ratingAvg).toBe(2)
})