const request = require('supertest')
const app = require('../src/app')
const Category = require('../src/models/Category')
const Event = require('../src/models/Event')
const EventUpdate = require('../src/models/EventUpdate')
const Reservation = require('../src/models/Reservation')
const Ticket = require('../src/models/Ticket')
const User = require('../src/models/User')
const service = require('../src/services/event-management.service')
const { startMongoReplicaSet } = require('./helpers/mongo-replica-set')

let stopMongoReplicaSet
let admin
let organizer
let otherOrganizer
let category

const organizerPermissions = 'events:create,events:update:own'

function asUser(user, permissions = user.role === 'admin' ? 'events:manage' : organizerPermissions) {
  return {
    'x-test-user-id': String(user._id),
    'x-test-user-role': user.role,
    'x-test-user-permissions': permissions,
  }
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

function fullEvent(name = 'Evento de prueba', overrides = {}) {
  return {
    name,
    description: 'Una experiencia completa para probar la gestión de eventos.',
    category: category._id,
    location: 'Teatro de prueba, San José',
    date: new Date(Date.now() + 5 * 86400000),
    ticketTypes: [{ name: 'General', price: 5000, capacity: 100, available: 100 }],
    contactEmail: 'contacto@example.com',
    summary: 'Una actividad para disfrutar en grupo.',
    venueName: 'Teatro de prueba',
    city: 'San José',
    province: 'San José',
    organizer: organizer._id,
    ...overrides,
  }
}

async function createReservation(event, user, ticketType, values = {}) {
  const quantity = values.quantity || 1
  const unitPrice = 5000
  return Reservation.create({
    event: event._id,
    user: user._id,
    quantity,
    ticketType: ticketType._id,
    ticketTypeName: ticketType.name,
    unitPrice,
    total: unitPrice * quantity,
    status: values.status || 'pending',
    paymentStatus: values.paymentStatus || 'pending',
  })
}

beforeAll(async () => {
  stopMongoReplicaSet = await startMongoReplicaSet()
  await Promise.all([
    Category.init(),
    Event.init(),
    EventUpdate.init(),
    Reservation.init(),
    Ticket.init(),
    User.init(),
  ])
})

afterAll(async () => {
  await stopMongoReplicaSet()
})

beforeEach(async () => {
  await Promise.all([
    Ticket.deleteMany({}),
    EventUpdate.deleteMany({}),
    Reservation.deleteMany({}),
    Event.deleteMany({}),
    Category.deleteMany({}),
    User.deleteMany({}),
  ])
  admin = await createUser('admin_lifecycle', 'admin')
  organizer = await createUser('organizer_lifecycle', 'organizer')
  otherOrganizer = await createUser('other_lifecycle', 'organizer')
  category = await Category.create({ name: 'Conciertos', slug: 'conciertos' })
})

describe('ciclo de vida de eventos', () => {
  test('publicar un borrador completo y rechazar un borrador incompleto', async () => {
    const completeDraft = await Event.create(fullEvent('Borrador completo', { status: 'draft' }))
    const incompleteDraft = await Event.create({
      name: 'Borrador incompleto',
      organizer: organizer._id,
      status: 'draft',
    })

    const published = await request(app)
      .post(`/api/v1/events/${completeDraft._id}/publish`)
      .set(asUser(organizer))
    const incomplete = await request(app)
      .post(`/api/v1/events/${incompleteDraft._id}/publish`)
      .set(asUser(organizer))

    expect(published.status).toBe(200)
    expect(published.body.status).toBe('published')
    expect(published.body.category.name).toBe('Conciertos')
    expect(incomplete.status).toBe(409)
    expect(incomplete.body.code).toBe('EVENT_INCOMPLETE')
    expect(incomplete.body.details.date).toBeDefined()
  })

  test('publicar rechaza eventos no borrador y eventos de otro organizador', async () => {
    const publishedEvent = await Event.create(fullEvent('Ya publicado', { status: 'published' }))
    const otherDraft = await Event.create(fullEvent('Borrador ajeno', { organizer: otherOrganizer._id }))

    const nonDraft = await request(app)
      .post(`/api/v1/events/${publishedEvent._id}/publish`)
      .set(asUser(organizer))
    const forbiddenOwner = await request(app)
      .post(`/api/v1/events/${otherDraft._id}/publish`)
      .set(asUser(organizer))

    expect(nonDraft.status).toBe(409)
    expect(nonDraft.body.code).toBe('EVENT_NOT_DRAFT')
    expect(forbiddenOwner.status).toBe(404)
    expect(forbiddenOwner.body.code).toBe('EVENT_NOT_FOUND')
  })

  test('duplicar crea un borrador sin ventas y conserva el organizador', async () => {
    const source = await Event.create(fullEvent('Evento original', { status: 'published' }))
    await createReservation(source, organizer, source.ticketTypes[0])

    const duplicate = await request(app)
      .post(`/api/v1/events/${source._id}/duplicate`)
      .set(asUser(organizer))

    expect(duplicate.status).toBe(201)
    expect(duplicate.body._id).not.toBe(String(source._id))
    expect(duplicate.body).toMatchObject({
      name: 'Evento original (copia)',
      status: 'draft',
      organizer: String(organizer._id),
    })
    expect(duplicate.body.ticketTypes[0].available).toBe(100)
    expect(duplicate.body.ticketTypes[0]._id).not.toBe(String(source.ticketTypes[0]._id))
    expect(await Reservation.countDocuments({ event: duplicate.body._id })).toBe(0)
  })

  test('duplicar oculta eventos de otro organizador y permite al admin', async () => {
    const source = await Event.create(fullEvent('Evento de organizador', { status: 'published' }))
    const forbiddenOwner = await request(app)
      .post(`/api/v1/events/${source._id}/duplicate`)
      .set(asUser(otherOrganizer))
    const adminCopy = await request(app)
      .post(`/api/v1/events/${source._id}/duplicate`)
      .set(asUser(admin))

    expect(forbiddenOwner.status).toBe(404)
    expect(adminCopy.status).toBe(201)
    expect(adminCopy.body.organizer).toBe(String(organizer._id))
  })

  test('cancelar actualiza evento, reservas, entradas, cupos y registra un EventUpdate', async () => {
    const event = await Event.create(fullEvent('Evento a cancelar', {
      status: 'published',
      ticketTypes: [{ name: 'General', price: 5000, capacity: 100, available: 95 }],
    }))
    const ticketType = event.ticketTypes[0]
    const pending = await createReservation(event, organizer, ticketType, { quantity: 2 })
    const confirmed = await createReservation(event, otherOrganizer, ticketType, {
      quantity: 3,
      status: 'confirmed',
      paymentStatus: 'paid',
    })
    const tickets = await Ticket.create([
      {
        code: 'LIFECYCLE-1',
        reservation: pending._id,
        event: event._id,
        user: organizer._id,
        qrValue: 'qr-pending',
      },
      {
        code: 'LIFECYCLE-2',
        reservation: confirmed._id,
        event: event._id,
        user: otherOrganizer._id,
        status: 'used',
        usedAt: new Date(),
        validatedBy: organizer._id,
        gate: 'Entrada principal',
        qrValue: 'qr-confirmed',
      },
    ])
    let domainEvent
    const onCancelled = payload => { domainEvent = payload }
    service.eventDomainEvents.once('event.cancelled', onCancelled)

    const response = await request(app)
      .post(`/api/v1/events/${event._id}/cancel`)
      .set(asUser(organizer))

    expect(response.status).toBe(200)
    expect(response.body.event.status).toBe('cancelled')
    expect(response.body.notified).toBe(0)
    expect(domainEvent).toEqual({
      eventId: String(event._id),
      reservationIds: expect.arrayContaining([String(pending._id), String(confirmed._id)]),
    })
    const reservations = await Reservation.find({ _id: { $in: [pending._id, confirmed._id] } })
    expect(reservations).toHaveLength(2)
    expect(reservations.every(item => item.status === 'cancelled' && item.cancelledBy === 'organizer')).toBe(true)
    const cancelledTickets = await Ticket.find({ _id: { $in: tickets.map(ticket => ticket._id) } })
    expect(cancelledTickets.every(ticket => ticket.status === 'cancelled' && !ticket.usedAt && !ticket.validatedBy))
      .toBe(true)
    const savedEvent = await Event.findById(event._id)
    expect(savedEvent.availableSpots).toBe(100)
    expect(savedEvent.ticketTypes[0].available).toBe(100)
    expect(await EventUpdate.findOne({ event: event._id, kind: 'cancelled', fields: [] })).not.toBeNull()
  })

  test('cancelar rechaza eventos ajenos, no publicados y ya cancelados', async () => {
    const publishedEvent = await Event.create(fullEvent('Evento ajeno', { status: 'published' }))
    const draftEvent = await Event.create(fullEvent('Evento borrador'))
    const cancelledEvent = await Event.create(fullEvent('Evento cancelado', { status: 'cancelled' }))

    const forbiddenOwner = await request(app)
      .post(`/api/v1/events/${publishedEvent._id}/cancel`)
      .set(asUser(otherOrganizer))
    const notPublished = await request(app)
      .post(`/api/v1/events/${draftEvent._id}/cancel`)
      .set(asUser(organizer))
    const alreadyCancelled = await request(app)
      .post(`/api/v1/events/${cancelledEvent._id}/cancel`)
      .set(asUser(organizer))

    expect(forbiddenOwner.status).toBe(404)
    expect(notPublished.status).toBe(409)
    expect(notPublished.body.code).toBe('EVENT_NOT_CANCELLABLE')
    expect(alreadyCancelled.status).toBe(409)
    expect(alreadyCancelled.body.code).toBe('EVENT_NOT_CANCELLABLE')
  })

  test('eliminar permite solo borradores propios y admite administradores', async () => {
    const ownDraft = await Event.create(fullEvent('Borrador propio'))
    const otherDraft = await Event.create(fullEvent('Borrador ajeno', { organizer: otherOrganizer._id }))
    const publishedEvent = await Event.create(fullEvent('No se elimina', { status: 'published' }))

    const forbiddenOwner = await request(app)
      .delete(`/api/v1/events/${otherDraft._id}`)
      .set(asUser(organizer))
    const notDraft = await request(app)
      .delete(`/api/v1/events/${publishedEvent._id}`)
      .set(asUser(organizer))
    const deleted = await request(app)
      .delete(`/api/v1/events/${ownDraft._id}`)
      .set(asUser(organizer))
    const adminDeleted = await request(app)
      .delete(`/api/v1/events/${otherDraft._id}`)
      .set(asUser(admin))

    expect(forbiddenOwner.status).toBe(404)
    expect(notDraft.status).toBe(409)
    expect(notDraft.body.code).toBe('EVENT_NOT_DELETABLE')
    expect(deleted.status).toBe(204)
    expect(await Event.findById(ownDraft._id)).toBeNull()
    expect(adminDeleted.status).toBe(204)
  })

  test('las operaciones requieren sesión y el permiso correspondiente', async () => {
    const draft = await Event.create(fullEvent('Borrador privado'))
    const anonymous = await request(app).post(`/api/v1/events/${draft._id}/publish`)
    const forbidden = await request(app)
      .post(`/api/v1/events/${draft._id}/publish`)
      .set(asUser(organizer, 'events:create'))

    expect(anonymous.status).toBe(401)
    expect(forbidden.status).toBe(403)
  })
})
