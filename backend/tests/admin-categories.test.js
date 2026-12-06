const request = require('supertest')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
const app = require('../src/app')
const Category = require('../src/models/Category')
const Event = require('../src/models/Event')

let mongo
let categoryId

const headers = {
  'x-test-user-id': String(new mongoose.Types.ObjectId()),
  'x-test-user-role': 'admin',
  'x-test-user-permissions': 'categories:manage',
}

beforeAll(async () => {
  mongo = await MongoMemoryServer.create()
  await mongoose.connect(mongo.getUri())
  await Category.init()
}, 60000)

afterAll(async () => {
  await mongoose.disconnect()
  if (mongo) await mongo.stop()
})

test('Rejects unauthenticated users', async () => {
  const response = await request(app)
    .get('/api/v1/admin/categories')

  expect(response.status).toBe(401)
})

test('Creates a category', async () => {
  const response = await request(app)
    .post('/api/v1/admin/categories')
    .set(headers)
    .send({ name: 'Música Nacional' })

  expect(response.status).toBe(201)
  expect(response.body.slug).toBe('musica-nacional')
  expect(response.body.events).toBe(0)

  categoryId = response.body._id
})

test('Rejects duplicate categories', async () => {
  const response = await request(app)
    .post('/api/v1/admin/categories')
    .set(headers)
    .send({ name: 'Musica Nacional' })

  expect(response.status).toBe(400)
})

test('Rejects invalid category names', async () => {
  const response = await request(app)
    .post('/api/v1/admin/categories')
    .set(headers)
    .send({ name: 'AB' })

  expect(response.status).toBe(400)
})

test('Lists categories', async () => {
  const response = await request(app)
    .get('/api/v1/admin/categories')
    .set(headers)

  expect(response.status).toBe(200)
  expect(response.body.length).toBe(1)
})

test('Updates a category and its slug', async () => {
  const response = await request(app)
    .patch(`/api/v1/admin/categories/${categoryId}`)
    .set(headers)
    .send({ name: 'Conciertos Nacionales' })

  expect(response.status).toBe(200)
  expect(response.body.slug).toBe('conciertos-nacionales')
})

test('Prevents deleting categories used by events', async () => {
  await Event.create({
    name: 'Concierto de prueba',
    category: categoryId,
    organizer: new mongoose.Types.ObjectId(),
    status: 'draft',
  })

  const response = await request(app)
    .delete(`/api/v1/admin/categories/${categoryId}`)
    .set(headers)

  expect(response.status).toBe(409)
  expect(response.body.code).toBe('CATEGORY_IN_USE')
})

test('Deletes unused categories', async () => {
  await Event.deleteMany({ category: categoryId })

  const response = await request(app)
    .delete(`/api/v1/admin/categories/${categoryId}`)
    .set(headers)

  expect(response.status).toBe(204)
  expect(await Category.findById(categoryId)).toBeNull()
})