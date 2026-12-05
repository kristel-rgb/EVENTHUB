const mongoose = require('mongoose')
const request = require('supertest')
const { startMongoReplicaSet } = require('./helpers/mongo-replica-set')

let app
let stopMongoReplicaSet

beforeAll(async () => {
  stopMongoReplicaSet = await startMongoReplicaSet()
  app = require('../src/app')
})

afterAll(async () => {
  await stopMongoReplicaSet()
})

test('importar solo app registra modelos y popula el organizador del catálogo', async () => {
  const organizerId = new mongoose.Types.ObjectId()
  const categoryId = new mongoose.Types.ObjectId()
  await mongoose.connection.collection('users').insertOne({
    _id: organizerId,
    name: 'Organizador de prueba',
    role: 'organizer',
  })
  await mongoose.connection.collection('categories').insertOne({
    _id: categoryId,
    name: 'Conciertos',
    slug: 'conciertos',
  })
  await mongoose.connection.collection('events').insertOne({
    name: 'Evento de prueba del catálogo',
    description: 'Este evento confirma el registro de modelos al importar la aplicación.',
    category: categoryId,
    location: 'Teatro de prueba, San José',
    date: new Date(Date.now() + 86400000),
    ticketTypes: [{ name: 'General', price: 5000, capacity: 100, available: 75 }],
    capacity: 100,
    availableSpots: 75,
    price: 5000,
    cancellationPolicy: '48h',
    status: 'published',
    organizer: organizerId,
  })

  const response = await request(app).get('/api/v1/events')

  expect(response.status).toBe(200)
  expect(response.body.items).toHaveLength(1)
  expect(response.body.items[0].organizer).toEqual({
    _id: String(organizerId),
    name: 'Organizador de prueba',
  })
})
