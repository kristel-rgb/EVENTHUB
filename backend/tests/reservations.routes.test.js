jest.mock('../../cloud/correos', () => ({
  correoEntradas: jest.fn().mockResolvedValue(),
  correoCancelacion: jest.fn().mockResolvedValue(),
  correoVerificacion: jest.fn().mockResolvedValue(),
  correoRecuperacion: jest.fn().mockResolvedValue(),
  correoInvitacion: jest.fn().mockResolvedValue(),
  correoContrasenaCambiada: jest.fn().mockResolvedValue(),
}))

const request = require('supertest')
const correos = require('../../cloud/correos')
const app = require('../src/app')
const Event = require('../src/models/Event')
const Reservation = require('../src/models/Reservation')
const Ticket = require('../src/models/Ticket')
const { readQrValue } = require('../src/utils/ticket-qr')
const { startMongoReplicaSet } = require('./helpers/mongo-replica-set')
const { asUser, createCategory, createEvent, createUser } = require('./helpers/fixtures')

let stop
let category
let organizer
let otherOrganizer
let admin
let client

beforeAll(async () => {
  process.env.QR_SECRET = 'secreto-de-prueba'
  stop = await startMongoReplicaSet()
  await Promise.all([Event.init(), Reservation.init(), Ticket.init()])
  category = await createCategory()
  organizer = await createUser('organizer')
  otherOrganizer = await createUser('organizer')
  admin = await createUser('admin')
  client = await createUser('attendee')
})

afterAll(async () => stop())

const buy = (user, event, body) => request(app).post(`/api/v1/events/${event._id}/reservations`).set(asUser(user)).send(body)

describe('POST /events/:id/reservations', () => {
  test('compra un tipo de entrada: confirma, emite una entrada por espacio, descuenta cupos y envía el correo', async () => {
    const event = await createEvent(organizer, category)
    const vip = event.ticketTypes[1]
    const res = await buy(client, event, { quantity: 2, ticketType: String(vip._id) })

    expect(res.status).toBe(201)
    expect(res.body.reservation).toMatchObject({ quantity: 2, total: 50000, ticketTypeName: 'VIP', status: 'confirmed', paymentStatus: 'paid' })
    expect(res.body.tickets).toHaveLength(2)
    expect(res.body.tickets[0].code).toMatch(/^EH-\d{8}$/)

    const fresh = await Event.findById(event._id)
    expect(fresh.ticketTypes[1].available).toBe(8)
    expect(fresh.availableSpots).toBe(58)
    expect(await Ticket.countDocuments({ reservation: res.body.reservation._id, status: 'active' })).toBe(2)
    expect(correos.correoEntradas).toHaveBeenCalledWith(client.email, client.name, expect.objectContaining({ name: event.name }), expect.any(Array))
  })

  test('un evento gratis queda como "free"', async () => {
    const event = await createEvent(organizer, category, { ticketTypes: [{ name: 'Libre', price: 0, capacity: 5, available: 5 }] })
    const res = await buy(client, event, { quantity: 1 })
    expect(res.status).toBe(201)
    expect(res.body.reservation.paymentStatus).toBe('free')
  })

  test('sin sesión responde 401', async () => {
    const event = await createEvent(organizer, category)
    const res = await request(app).post(`/api/v1/events/${event._id}/reservations`).send({ quantity: 1 })
    expect(res.status).toBe(401)
  })

  test('una organización no compra y un perfil incompleto (cuenta de Google) tampoco', async () => {
    const event = await createEvent(organizer, category)
    const general = String(event.ticketTypes[0]._id)
    expect((await buy(organizer, event, { quantity: 1, ticketType: general })).status).toBe(403)

    const google = await createUser('attendee', { phone: null, idType: null, idNumber: null, birthDate: null, address: null })
    const res = await buy(google, event, { quantity: 1, ticketType: general })
    expect(res.status).toBe(403)
    expect(res.body.code).toBe('PROFILE_INCOMPLETE')
  })

  test('valida tipo de entrada, cantidad y estado del evento', async () => {
    const event = await createEvent(organizer, category)
    const general = String(event.ticketTypes[0]._id)
    expect((await buy(client, event, { quantity: 1 })).body.code).toBe('INVALID_TICKET_TYPE')
    expect((await buy(client, event, { quantity: 7, ticketType: general })).body.code).toBe('INVALID_QUANTITY')
    expect((await buy(client, event, { quantity: 0, ticketType: general })).body.code).toBe('INVALID_QUANTITY')

    const draft = await createEvent(organizer, category, { status: 'draft' })
    expect((await buy(client, draft, { quantity: 1, ticketType: general })).status).toBe(404)
    const cancelled = await createEvent(organizer, category, { status: 'cancelled' })
    expect((await buy(client, cancelled, { quantity: 1, ticketType: general })).body.code).toBe('EVENT_NOT_AVAILABLE')
  })

  test('avisa cuántas quedan cuando no alcanzan', async () => {
    const event = await createEvent(organizer, category, { ticketTypes: [{ name: 'General', price: 5000, capacity: 3, available: 3 }] })
    const res = await buy(client, event, { quantity: 4 })
    expect(res.status).toBe(409)
    expect(res.body).toMatchObject({ code: 'NOT_ENOUGH_SPOTS', message: 'Solo quedan 3 entradas General.' })
  })

  test('concurrencia: 10 personas compran el último espacio a la vez y solo una lo consigue', async () => {
    const event = await createEvent(organizer, category, { ticketTypes: [{ name: 'General', price: 5000, capacity: 1, available: 1 }] })
    const buyers = await Promise.all(Array.from({ length: 10 }, () => createUser('attendee')))

    const results = await Promise.all(buyers.map(user => buy(user, event, { quantity: 1 })))

    expect(results.filter(r => r.status === 201)).toHaveLength(1)
    expect(results.filter(r => r.status === 409 && r.body.code === 'NOT_ENOUGH_SPOTS')).toHaveLength(9)
    const fresh = await Event.findById(event._id)
    expect(fresh.ticketTypes[0].available).toBe(0)
    expect(fresh.availableSpots).toBe(0)
    expect(await Reservation.countDocuments({ event: event._id })).toBe(1)
    expect(await Ticket.countDocuments({ event: event._id })).toBe(1)
  })
})

describe('Mis entradas y cancelar (cliente)', () => {
  test('GET /me/tickets trae el QR firmado, el evento y si se puede cancelar', async () => {
    const buyer = await createUser('attendee')
    const event = await createEvent(organizer, category)
    await buy(buyer, event, { quantity: 2, ticketType: String(event.ticketTypes[0]._id) })

    const res = await request(app).get('/api/v1/me/tickets').set(asUser(buyer))
    expect(res.status).toBe(200)
    expect(res.body).toHaveLength(2)
    const [ticket] = res.body
    expect(readQrValue(ticket.qrValue)).toBe(ticket._id)
    expect(ticket.event).toMatchObject({ name: event.name, category: { slug: category.slug } })
    expect(ticket.reservation).toMatchObject({ quantity: 2, ticketTypeName: 'General', canCancel: true, cancelBlockedReason: null })
    expect(ticket.holder.name).toBe(buyer.name)
  })

  test('cancela su reservación: devuelve los espacios y cancela las entradas', async () => {
    const buyer = await createUser('attendee')
    const event = await createEvent(organizer, category)
    const { body } = await buy(buyer, event, { quantity: 3, ticketType: String(event.ticketTypes[0]._id) })

    const res = await request(app).post(`/api/v1/me/reservations/${body.reservation._id}/cancel`).set(asUser(buyer))
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ status: 'cancelled', cancelledBy: 'customer', canCancel: false })
    expect((await Event.findById(event._id)).ticketTypes[0].available).toBe(50)
    expect(await Ticket.countDocuments({ reservation: body.reservation._id, status: 'cancelled' })).toBe(3)
    expect(correos.correoCancelacion).toHaveBeenCalled()

    const again = await request(app).post(`/api/v1/me/reservations/${body.reservation._id}/cancel`).set(asUser(buyer))
    expect(again.body.code).toBe('RESERVATION_ALREADY_CANCELLED')
  })

  test('respeta la política del evento (48 h) y no deja cancelar reservaciones ajenas', async () => {
    const buyer = await createUser('attendee')
    const soon = await createEvent(organizer, category, { date: new Date(Date.now() + 20 * 3_600_000) })
    const { body } = await buy(buyer, soon, { quantity: 1, ticketType: String(soon.ticketTypes[0]._id) })

    const res = await request(app).post(`/api/v1/me/reservations/${body.reservation._id}/cancel`).set(asUser(buyer))
    expect(res.status).toBe(409)
    expect(res.body.code).toBe('CANCELLATION_WINDOW_CLOSED')

    const stranger = await createUser('attendee')
    const other = await request(app).post(`/api/v1/me/reservations/${body.reservation._id}/cancel`).set(asUser(stranger))
    expect(other.status).toBe(404)
  })

  test('reenviar: espera un minuto desde el último envío', async () => {
    const buyer = await createUser('attendee')
    const event = await createEvent(organizer, category)
    const { body } = await buy(buyer, event, { quantity: 1, ticketType: String(event.ticketTypes[0]._id) })
    const url = `/api/v1/me/reservations/${body.reservation._id}/resend`

    expect((await request(app).post(url).set(asUser(buyer))).status).toBe(429)
    await Reservation.updateOne({ _id: body.reservation._id }, { $set: { ticketsSentAt: new Date(Date.now() - 120_000) } })
    const res = await request(app).post(url).set(asUser(buyer))
    expect(res.status).toBe(200)
    expect(res.body.sentTo).toMatch(/^a••••\d@example\.com$/)
  })

  test('GET /me/reservations filtra por estado', async () => {
    const buyer = await createUser('attendee')
    const event = await createEvent(organizer, category)
    await buy(buyer, event, { quantity: 1, ticketType: String(event.ticketTypes[0]._id) })
    const res = await request(app).get('/api/v1/me/reservations?status=confirmed').set(asUser(buyer))
    expect(res.status).toBe(200)
    expect(res.body).toHaveLength(1)
    expect(res.body[0]).toMatchObject({ status: 'confirmed', code: expect.stringMatching(/^R-[0-9A-F]{4}$/) })
    expect(res.body[0].customer.email).toContain('••••')
    expect((await request(app).get('/api/v1/me/reservations?status=raro').set(asUser(buyer))).status).toBe(400)
  })
})

describe('Reservaciones del organizador', () => {
  test('solo ve las de sus eventos, con búsqueda sin tildes, conteos y resumen', async () => {
    const own = await createEvent(organizer, category)
    const foreign = await createEvent(otherOrganizer, category)
    const jose = await createUser('attendee', { name: 'José Rodríguez' })
    await buy(jose, own, { quantity: 2, ticketType: String(own.ticketTypes[0]._id) })
    await buy(client, foreign, { quantity: 1, ticketType: String(foreign.ticketTypes[0]._id) })

    const res = await request(app).get(`/api/v1/organizer/reservations?event=${own._id}&q=jose rodriguez`).set(asUser(organizer))
    expect(res.status).toBe(200)
    expect(res.body.total).toBe(1)
    expect(res.body.items[0].customer.name).toBe('José Rodríguez')
    expect(res.body.counts).toMatchObject({ all: 1, confirmed: 1 })
    expect(res.body.summary).toMatchObject({ ticketsSold: 2, revenue: 20000, capacity: 60, unitPrice: 10000 })

    const notMine = await request(app).get(`/api/v1/organizer/reservations?event=${foreign._id}`).set(asUser(organizer))
    expect(notMine.status).toBe(404)
  })

  test('busca por código de entrada y el detalle trae el correo completo y las entradas', async () => {
    const event = await createEvent(organizer, category)
    const buyer = await createUser('attendee')
    const { body } = await buy(buyer, event, { quantity: 2, ticketType: String(event.ticketTypes[0]._id) })

    const found = await request(app).get(`/api/v1/organizer/reservations?q=${body.tickets[1].code}`).set(asUser(organizer))
    expect(found.body.items.map(i => i._id)).toContain(body.reservation._id)

    const detail = await request(app).get(`/api/v1/organizer/reservations/${body.reservation._id}`).set(asUser(organizer))
    expect(detail.status).toBe(200)
    expect(detail.body.customer).toMatchObject({ email: buyer.email, phone: '88881234' })
    expect(detail.body.tickets).toHaveLength(2)

    const other = await request(app).get(`/api/v1/organizer/reservations/${body.reservation._id}`).set(asUser(otherOrganizer))
    expect(other.status).toBe(404)
  })

  test('el organizador cancela sin el límite de la política y el Super Admin ve todo', async () => {
    const event = await createEvent(organizer, category, { date: new Date(Date.now() + 5 * 3_600_000) })
    const { body } = await buy(client, event, { quantity: 1, ticketType: String(event.ticketTypes[0]._id) })
    const res = await request(app).post(`/api/v1/organizer/reservations/${body.reservation._id}/cancel`).set(asUser(organizer))
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ status: 'cancelled', cancelledBy: 'organizer' })

    const all = await request(app).get('/api/v1/organizer/reservations').set(asUser(admin))
    expect(all.status).toBe(200)
    expect(all.body.total).toBeGreaterThan(1)
  })

  test('un cliente no entra al panel', async () => {
    const res = await request(app).get('/api/v1/organizer/reservations').set(asUser(client))
    expect(res.status).toBe(403)
  })
})
