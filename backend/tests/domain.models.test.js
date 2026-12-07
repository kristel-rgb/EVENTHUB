const mongoose = require('mongoose')
const Category = require('../src/models/Category')
const Event = require('../src/models/Event')
const EventUpdate = require('../src/models/EventUpdate')
const Report = require('../src/models/Report')
const Reservation = require('../src/models/Reservation')
const Review = require('../src/models/Review')
const Ticket = require('../src/models/Ticket')
const User = require('../src/models/User')
const { startMongoReplicaSet } = require('./helpers/mongo-replica-set')

const models = [Category, Event, Reservation, Ticket, Review, EventUpdate, Report, User]
let stopMongoReplicaSet

const id = () => new mongoose.Types.ObjectId()

function validEvent(overrides = {}) {
  return new Event({
    name: 'Festival de música local',
    description: 'Una experiencia musical para disfrutar en comunidad durante toda la noche.',
    category: id(),
    location: 'Teatro Nacional, San José',
    date: new Date('2030-01-01T20:00:00Z'),
    ticketTypes: [{ name: 'General', price: 10000, capacity: 100, available: 75 }],
    capacity: 1,
    availableSpots: 1,
    price: 1,
    organizer: id(),
    ...overrides,
  })
}

function indexExists(Model, keys, options = {}) {
  return Model.schema.indexes().some(([indexKeys, indexOptions]) => (
    JSON.stringify(indexKeys) === JSON.stringify(keys)
    && Object.entries(options).every(([key, value]) => indexOptions[key] === value)
  ))
}

describe('validaciones e índices de los modelos de dominio', () => {
  beforeAll(async () => {
    stopMongoReplicaSet = await startMongoReplicaSet()
    await Promise.all(models.map(Model => Model.init()))
  })

  afterAll(async () => {
    await stopMongoReplicaSet()
  })

  test('Category requiere nombre y slug válido y declara índices únicos', () => {
    const invalid = new Category({ name: 'Música', slug: 'Música y más' })
    expect(invalid.validateSync().errors.slug).toBeDefined()
    expect(indexExists(Category, { slug: 1 }, { unique: true })).toBe(true)
    expect(indexExists(Category, { name: 1 }, { unique: true })).toBe(true)
  })

  test('Event calcula totales de entradas, valida su estado e índices', async () => {
    const event = validEvent()
    await expect(event.validate()).resolves.toBeUndefined()
    expect(event.capacity).toBe(100)
    expect(event.availableSpots).toBe(75)
    expect(event.price).toBe(10000)

    await expect(validEvent({ status: 'private' }).validate()).rejects.toHaveProperty('errors.status')
    await expect(validEvent({ status: 'published', ticketTypes: [] }).validate())
      .rejects.toHaveProperty('errors.ticketTypes')
    expect(indexExists(Event, { status: 1, date: 1 })).toBe(true)
    expect(indexExists(Event, { category: 1, status: 1, date: 1 })).toBe(true)
    expect(indexExists(Event, { organizer: 1, date: -1 })).toBe(true)
    expect(indexExists(Event, { organizer: 1, status: 1, updatedAt: -1 })).toBe(true)
    expect(indexExists(Event, { location: 1 })).toBe(true)
    expect(indexExists(Event, { name: 'text', location: 'text' })).toBe(true)
  })

  test('Reservation valida cantidad y total e índices de consulta', () => {
    const reservation = new Reservation({
      event: id(), user: id(), quantity: 2, ticketType: id(), ticketTypeName: 'General',
      unitPrice: 1000, total: 2500,
    })
    const error = reservation.validateSync()
    expect(error.errors.total).toBeDefined()

    expect(indexExists(Reservation, { event: 1, status: 1, createdAt: -1 })).toBe(true)
    expect(indexExists(Reservation, { user: 1, status: 1, createdAt: -1 })).toBe(true)
    expect(indexExists(Reservation, { status: 1, expiresAt: 1 })).toBe(true)
    expect(indexExists(Reservation, { createdAt: 1 })).toBe(true)
  })

  test('Ticket valida estados y declara índices únicos y de consulta', () => {
    const ticket = new Ticket({ status: 'invalid' })
    const error = ticket.validateSync()
    expect(error.errors.code).toBeDefined()
    expect(error.errors.status).toBeDefined()
    expect(error.errors.qrValue).toBeDefined()

    expect(indexExists(Ticket, { code: 1 }, { unique: true })).toBe(true)
    expect(indexExists(Ticket, { user: 1 })).toBe(true)
    expect(indexExists(Ticket, { event: 1, status: 1 })).toBe(true)
    expect(indexExists(Ticket, { event: 1, usedAt: -1 })).toBe(true)
    expect(indexExists(Ticket, { reservation: 1 })).toBe(true)
  })

  test('Review valida rating, comentario y unicidad por evento y autor', () => {
    const review = new Review({ event: id(), user: id(), rating: 6, comment: 'Corto' })
    const error = review.validateSync()
    expect(error.errors.rating).toBeDefined()
    expect(error.errors.comment).toBeDefined()

    expect(indexExists(Review, { event: 1, user: 1 }, { unique: true })).toBe(true)
    expect(indexExists(Review, { event: 1, hidden: 1, createdAt: -1 })).toBe(true)
    expect(indexExists(Review, { hidden: 1, hiddenAt: -1 })).toBe(true)
  })

  test('EventUpdate valida tipo y campos permitidos e indexa el historial', () => {
    const update = new EventUpdate({ event: id(), kind: 'created', fields: ['price'], message: 'Cambio aplicado' })
    const error = update.validateSync()
    expect(error.errors.kind).toBeDefined()
    expect(error.errors['fields.0']).toBeDefined()
    expect(indexExists(EventUpdate, { event: 1, createdAt: -1 })).toBe(true)
  })

  test('Report valida formato y los datos requeridos por tipo', () => {
    const report = new Report({
      owner: id(), type: 'event-reservations', format: 'xml', title: 'Reporte',
    })
    const error = report.validateSync()
    expect(error.errors.format).toBeDefined()
    expect(error.errors.event).toBeDefined()
    expect(indexExists(Report, { owner: 1, createdAt: -1 })).toBe(true)

    const completedReport = new Report({
      owner: id(), type: 'organizer-summary', format: 'csv', period: 30,
      title: 'Resumen semanal', status: 'ready',
    })
    expect(completedReport.validateSync().errors.s3Key).toBeDefined()
  })

  test('MongoDB crea los índices declarados y rechaza nombres de categoría duplicados', async () => {
    for (const Model of models) {
      const actualIndexes = await Model.collection.indexes()
      expect(actualIndexes.length - 1).toBeGreaterThanOrEqual(Model.schema.indexes().length)
    }

    await Category.create({ name: 'Música', slug: 'musica' })
    await expect(Category.create({ name: 'musica', slug: 'musica-alternativa' }))
      .rejects.toMatchObject({ code: 11000 })
  })
})
