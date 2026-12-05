const mongoose = require('mongoose')
const request = require('supertest')
const app = require('../src/app')
const Category = require('../src/models/Category')
const Event = require('../src/models/Event')
const EventUpdate = require('../src/models/EventUpdate')
const Reservation = require('../src/models/Reservation')
const User = require('../src/models/User')
const { startMongoReplicaSet } = require('./helpers/mongo-replica-set')

let stopMongoReplicaSet
let admin
let organizer
let otherOrganizer
let category

const permissions = {
  organizer: 'events:read:own,events:create,events:update:own',
  admin: 'events:manage',
}

function createUser(username, role) {
  return User.create({
    name: username,
    username,
    firstName: username,
    lastName1: 'Prueba',
    email: `${username}@example.com`,
    role,
    passwordHash: 'test-password-hash',
  })
}

function asUser(user, permission = permissions[user.role]) {
  return {
    'x-test-user-id': String(user._id),
    'x-test-user-role': user.role,
    'x-test-user-permissions': permission,
  }
}

function eventInput(name = 'Evento para organizar') {
  return {
    name,
    category: String(category._id),
    summary: 'Una experiencia para disfrutar en grupo.',
    description: 'Un evento con información completa para probar las validaciones.',
    date: new Date(Date.now() + 2 * 86400000).toISOString(),
    venueName: 'Teatro de prueba',
    city: 'San José',
    province: 'San José',
    contactEmail: 'contacto@example.com',
    ticketTypes: [{ name: 'General', price: 5000, capacity: 100 }],
  }
}

async function createPublishedEvent(owner = organizer, name = 'Evento publicado') {
  return Event.create({
    ...eventInput(name),
    status: 'published',
    location: 'Teatro de prueba, San José',
    organizer: owner._id,
    ticketTypes: [{ name: 'General', price: 5000, capacity: 100, available: 80 }],
  })
}

beforeAll(async () => {
  stopMongoReplicaSet = await startMongoReplicaSet()
  await Promise.all([
    Category.init(),
    Event.init(),
    EventUpdate.init(),
    Reservation.init(),
    User.init(),
  ])
})

afterAll(async () => {
  await stopMongoReplicaSet()
})

beforeEach(async () => {
  await Promise.all([
    EventUpdate.deleteMany({}),
    Reservation.deleteMany({}),
    Event.deleteMany({}),
    Category.deleteMany({}),
    User.deleteMany({}),
  ])
  admin = await createUser('admin_user', 'admin')
  organizer = await createUser('organizer_user', 'organizer')
  otherOrganizer = await createUser('other_organizer', 'organizer')
  category = await Category.create({ name: 'Conciertos', slug: 'conciertos' })
})

describe('gestión de eventos', () => {
  test('GET /organizer/events requiere sesión y permiso de eventos', async () => {
    const anonymous = await request(app).get('/api/v1/organizer/events')
    const forbidden = await request(app)
      .get('/api/v1/organizer/events')
      .set(asUser(organizer, ''))

    expect(anonymous.status).toBe(401)
    expect(forbidden.status).toBe(403)
  })

  test('GET /organizer/events limita al dueño, busca y pagina; admin lista todos', async () => {
    await createPublishedEvent(organizer, 'Festival propio')
    await createPublishedEvent(otherOrganizer, 'Festival ajeno')
    await Event.create({
      name: 'Borrador de prueba',
      organizer: organizer._id,
      status: 'draft',
    })

    const own = await request(app)
      .get('/api/v1/organizer/events?q=propio&limit=1')
      .set(asUser(organizer))
    const adminList = await request(app)
      .get('/api/v1/organizer/events?page=1&limit=1')
      .set(asUser(admin))

    expect(own.status).toBe(200)
    expect(own.body).toMatchObject({
      page: 1,
      limit: 1,
      total: 1,
      counts: { all: 2, published: 1, draft: 1, finished: 0, cancelled: 0 },
    })
    expect(own.body.items[0].name).toBe('Festival propio')
    expect(adminList.status).toBe(200)
    expect(adminList.body.total).toBe(3)
    expect(adminList.body.counts.all).toBe(3)
  })

  test('POST /events exige permiso y crea un borrador ligado al token', async () => {
    const anonymous = await request(app).post('/api/v1/events').send({ name: 'Nuevo evento' })
    const forbidden = await request(app)
      .post('/api/v1/events')
      .set(asUser(organizer, 'events:read:own'))
      .send({ name: 'Nuevo evento' })
    const created = await request(app)
      .post('/api/v1/events')
      .set(asUser(organizer))
      .send({
        name: 'Borrador mínimo',
        organizer: String(otherOrganizer._id),
        status: 'published',
      })

    expect(anonymous.status).toBe(401)
    expect(forbidden.status).toBe(403)
    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({
      name: 'Borrador mínimo',
      status: 'draft',
      organizer: String(organizer._id),
      capacity: 0,
      ticketTypes: [],
    })
  })

  test('POST /events valida campos y fechas del formulario', async () => {
    const invalid = await request(app)
      .post('/api/v1/events')
      .set(asUser(organizer))
      .send({
        name: 'Evento inválido',
        date: 'ayer',
        ticketTypes: [{ name: 'G', price: -1, capacity: 0 }],
      })

    expect(invalid.status).toBe(400)
    expect(invalid.body).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: {
        date: expect.any(String),
        'ticketTypes.0.price': expect.any(String),
      },
    })
  })

  test('PATCH /events/:id solo permite editar al dueño o a un admin', async () => {
    const event = await createPublishedEvent()
    const other = await request(app)
      .patch(`/api/v1/events/${event._id}`)
      .set(asUser(otherOrganizer))
      .send({ summary: 'Texto actualizado para este evento.' })
    const owner = await request(app)
      .patch(`/api/v1/events/${event._id}`)
      .set(asUser(organizer))
      .send({ summary: 'Texto actualizado por su dueño.' })
    const adminEdit = await request(app)
      .patch(`/api/v1/events/${event._id}`)
      .set(asUser(admin))
      .send({ summary: 'Texto actualizado por administración.' })

    expect(other.status).toBe(404)
    expect(other.body.code).toBe('EVENT_NOT_FOUND')
    expect(owner.status).toBe(200)
    expect(owner.body.summary).toBe('Texto actualizado por su dueño.')
    expect(adminEdit.status).toBe(200)
  })

  test('PATCH /events/:id devuelve 404 si no existe y valida capacidad vendida', async () => {
    const event = await createPublishedEvent()
    const missing = await request(app)
      .patch(`/api/v1/events/${new mongoose.Types.ObjectId()}`)
      .set(asUser(organizer))
      .send({ summary: 'Un resumen actualizado.' })
    const invalidCapacity = await request(app)
      .patch(`/api/v1/events/${event._id}`)
      .set(asUser(organizer))
      .send({
        ticketTypes: [{ _id: String(event.ticketTypes[0]._id), name: 'General', price: 5000, capacity: 10 }],
      })

    expect(missing.status).toBe(404)
    expect(missing.body.code).toBe('EVENT_NOT_FOUND')
    expect(invalidCapacity.status).toBe(400)
    expect(invalidCapacity.body.details['ticketTypes.0.capacity']).toBeDefined()
  })

  test('PATCH de fecha y lugar publicados registra EventUpdate', async () => {
    const event = await createPublishedEvent()
    const response = await request(app)
      .patch(`/api/v1/events/${event._id}`)
      .set(asUser(organizer))
      .send({
        date: new Date(Date.now() + 10 * 86400000).toISOString(),
        venueName: 'Auditorio nuevo',
        city: 'Cartago',
        province: 'Cartago',
      })
    const update = await EventUpdate.findOne({ event: event._id }).lean()

    expect(response.status).toBe(200)
    expect(response.body.location).toBe('Auditorio nuevo, Cartago')
    expect(update).toMatchObject({
      kind: 'changed',
      fields: ['date', 'venue'],
      message: 'Cambió la fecha y el lugar del evento.',
    })
  })

  test('PATCH con fecha inválida responde con error de validación', async () => {
    const event = await createPublishedEvent()
    const response = await request(app)
      .patch(`/api/v1/events/${event._id}`)
      .set(asUser(organizer))
      .send({ date: '2020-02-30T12:00:00Z' })

    expect(response.status).toBe(400)
    expect(response.body.code).toBe('VALIDATION_ERROR')
    expect(response.body.details.date).toBeDefined()
  })
})
