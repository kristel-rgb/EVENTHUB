jest.mock('../../cloud/correos', () => ({
  correoEntradas: jest.fn().mockResolvedValue(),
  correoCancelacion: jest.fn().mockResolvedValue(),
  correoVerificacion: jest.fn().mockResolvedValue(),
  correoRecuperacion: jest.fn().mockResolvedValue(),
  correoInvitacion: jest.fn().mockResolvedValue(),
  correoContrasenaCambiada: jest.fn().mockResolvedValue(),
}))
jest.mock('../../cloud/reportes', () => ({
  generarReporte: jest.fn(),
  linkDescarga: jest.fn().mockResolvedValue('https://s3.example.com/reporte-firmado'),
}))
jest.mock('../../cloud/storage', () => ({
  createUploadIntent: jest.fn(),
}))

const request = require('supertest')
const reportes = require('../../cloud/reportes')
const storage = require('../../cloud/storage')
const app = require('../src/app')
const Event = require('../src/models/Event')
const EventUpdate = require('../src/models/EventUpdate')
const Reservation = require('../src/models/Reservation')
const Review = require('../src/models/Review')
const Ticket = require('../src/models/Ticket')
const { startMongoReplicaSet } = require('./helpers/mongo-replica-set')
const { asUser, createCategory, createEvent, createUser } = require('./helpers/fixtures')

let stop
let category
let organizer
let otherOrganizer
let admin

beforeAll(async () => {
  process.env.QR_SECRET = 'secreto-de-prueba'
  stop = await startMongoReplicaSet()
  await Promise.all([Event.init(), Reservation.init(), Ticket.init(), Review.init()])
  category = await createCategory()
  organizer = await createUser('organizer')
  otherOrganizer = await createUser('organizer')
  admin = await createUser('admin')
})

afterAll(async () => stop())

async function purchase(event, buyer, quantity = 1) {
  const res = await request(app).post(`/api/v1/events/${event._id}/reservations`).set(asUser(buyer))
    .send({ quantity, ticketType: String(event.ticketTypes[0]._id) })
  expect(res.status).toBe(201)
  return res.body
}

/** Pasa la fecha del evento al pasado (para validar en la puerta o calificar) */
const moveEventTo = (event, date) => Event.updateOne({ _id: event._id }, { $set: { date } })

describe('Validar entradas en la puerta', () => {
  test('valida con el QR una sola vez, aunque dos puertas lo escaneen a la vez', async () => {
    const event = await createEvent(organizer, category)
    const buyer = await createUser('attendee')
    await purchase(event, buyer, 2)
    await moveEventTo(event, new Date(Date.now() + 3_600_000))
    const { body: [ticket] } = await request(app).get('/api/v1/me/tickets').set(asUser(buyer))

    const scan = () => request(app).post('/api/v1/tickets/validate').set(asUser(organizer))
      .send({ event: String(event._id), qrValue: ticket.qrValue, gate: 'Puerta 1' })
    const [a, b] = await Promise.all([scan(), scan()])
    const ok = [a, b].find(r => r.status === 200)
    const rejected = [a, b].find(r => r.status === 409)

    expect(ok.body).toMatchObject({ result: 'valid', holder: { name: buyer.name }, gate: 'Puerta 1', sold: 2, checkedIn: 1, canUndo: true })
    expect(ok.body.ticket.position).toEqual({ n: expect.any(Number), of: 2 })
    expect(rejected.body.code).toBe('TICKET_ALREADY_USED')
    expect(rejected.body.details.holder.name).toBe(buyer.name)
  })

  test('rechaza un QR falsificado, una entrada de otro evento y una cancelada', async () => {
    const event = await createEvent(organizer, category)
    const other = await createEvent(organizer, category)
    const buyer = await createUser('attendee')
    const bought = await purchase(other, buyer)
    const validate = body => request(app).post('/api/v1/tickets/validate').set(asUser(organizer)).send({ event: String(event._id), ...body })

    const ticket = await Ticket.findById(bought.tickets[0]._id).select('+qrValue').lean()
    const forged = `${ticket.qrValue.slice(0, -1)}${ticket.qrValue.endsWith('A') ? 'B' : 'A'}`
    expect((await validate({ qrValue: forged })).body.code).toBe('TICKET_INVALID')

    const wrong = await validate({ code: bought.tickets[0].code })
    expect(wrong.body.code).toBe('TICKET_WRONG_EVENT')
    expect(wrong.body.details.eventName).toBe(other.name)

    await request(app).post(`/api/v1/organizer/reservations/${bought.reservation._id}/cancel`).set(asUser(organizer))
    const cancelled = await request(app).post('/api/v1/tickets/validate').set(asUser(organizer))
      .send({ event: String(other._id), code: bought.tickets[0].code })
    expect(cancelled.body.code).toBe('TICKET_CANCELLED')
  })

  test('el código escrito a mano sirve con espacios y guiones, y se puede deshacer en 2 minutos', async () => {
    const event = await createEvent(organizer, category)
    const bought = await purchase(event, await createUser('attendee'))
    const digits = bought.tickets[0].code.slice(3)
    const res = await request(app).post('/api/v1/tickets/validate').set(asUser(organizer))
      .send({ event: String(event._id), code: `eh ${digits.slice(0, 4)}-${digits.slice(4)}` })
    expect(res.status).toBe(200)

    const otherStaff = await request(app).post(`/api/v1/tickets/${res.body.ticket._id}/undo-validation`).set(asUser(admin))
    expect(otherStaff.status).toBe(403)
    const undo = await request(app).post(`/api/v1/tickets/${res.body.ticket._id}/undo-validation`).set(asUser(organizer))
    expect(undo.status).toBe(200)
    expect(undo.body.checkedIn).toBe(0)

    await request(app).post('/api/v1/tickets/validate').set(asUser(organizer)).send({ event: String(event._id), code: bought.tickets[0].code })
    await Ticket.updateOne({ _id: res.body.ticket._id }, { $set: { usedAt: new Date(Date.now() - 3 * 60_000) } })
    const late = await request(app).post(`/api/v1/tickets/${res.body.ticket._id}/undo-validation`).set(asUser(organizer))
    expect(late.body.code).toBe('UNDO_EXPIRED')
  })

  test('lista los eventos de los próximos 7 días (también los que ya empezaron) y el contador', async () => {
    const today = await createEvent(organizer, category)
    await purchase(today, await createUser('attendee'), 3)
    await Event.updateOne({ _id: today._id }, { $set: { date: new Date(Date.now() - 3_600_000), status: 'finished' } })
    const later = await createEvent(organizer, category, { date: new Date(Date.now() + 30 * 86_400_000) })

    const list = await request(app).get('/api/v1/organizer/checkin/events').set(asUser(organizer))
    const ids = list.body.map(e => e._id)
    expect(ids).toContain(String(today._id))
    expect(ids).not.toContain(String(later._id))
    expect(list.body.find(e => e._id === String(today._id))).toMatchObject({ sold: 3, checkedIn: 0 })

    const status = await request(app).get(`/api/v1/organizer/checkin?event=${today._id}`).set(asUser(organizer))
    expect(status.body).toMatchObject({ event: { name: today.name }, sold: 3, checkedIn: 0, recent: [] })
    expect((await request(app).get(`/api/v1/organizer/checkin?event=${today._id}`).set(asUser(otherOrganizer))).status).toBe(404)
  })
})

describe('Panel del organizador', () => {
  test('GET /organizer/events/:id trae el evento para editar, con lo vendido por tipo', async () => {
    const event = await createEvent(organizer, category)
    await purchase(event, await createUser('attendee'), 4)
    const res = await request(app).get(`/api/v1/organizer/events/${event._id}`).set(asUser(organizer))
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ name: event.name, category: { slug: category.slug }, reserved: 4, revenue: 40000, displayStatus: 'published' })
    expect(res.body.ticketTypes[0]).toMatchObject({ name: 'General', sold: 4 })
    expect((await request(app).get(`/api/v1/organizer/events/${event._id}`).set(asUser(otherOrganizer))).status).toBe(404)
  })

  test('GET /organizer/stats calcula ventas, ocupación, avisos y actividad reciente', async () => {
    const org = await createUser('organizer')
    const event = await createEvent(org, category, { ticketTypes: [{ name: 'General', price: 10000, capacity: 10, available: 10 }] })
    await createEvent(org, category, { status: 'draft' })
    await purchase(event, await createUser('attendee'), 3)
    await purchase(event, await createUser('attendee', { firstName: 'Ana', lastName1: 'Mora' }), 6)

    const res = await request(app).get('/api/v1/organizer/stats?period=7').set(asUser(org))
    expect(res.status).toBe(200)
    expect(res.body.kpis.revenue.value).toBe(90000)
    expect(res.body.kpis.ticketsSold.value).toBe(9)
    expect(res.body.kpis.occupancyRate.value).toBe(90)
    expect(res.body.kpis.events).toEqual({ active: 1, draft: 1, cancelled: 0 })
    expect(res.body.sales.current).toHaveLength(7)
    expect(res.body.nextEvent).toMatchObject({ name: event.name, reserved: 9, capacity: 10 })
    expect(res.body.alerts.map(a => a.type)).toEqual(['almost_full', 'drafts'])
    expect(res.body.recentActivity[0]).toMatchObject({ type: 'reservation', userName: 'Ana M.', quantity: 6 })
    expect((await request(app).get('/api/v1/organizer/stats?period=5').set(asUser(org))).status).toBe(400)
  })
})

describe('Reseñas (RF-07)', () => {
  test('solo califica quien asistió, después del evento, una vez; el autor edita y borra', async () => {
    const event = await createEvent(organizer, category)
    const attendee = await createUser('attendee', { firstName: 'Luis', lastName1: 'Castro' })
    const stranger = await createUser('attendee')
    await purchase(event, attendee)
    const post = (user, body) => request(app).post(`/api/v1/events/${event._id}/reviews`).set(asUser(user)).send(body)
    const review = { rating: 5, comment: 'Excelente sonido y muy puntual.' }

    expect((await post(attendee, review)).body.message).toBe('Vas a poder calificarlo cuando el evento ocurra.')
    await moveEventTo(event, new Date(Date.now() - 86_400_000))
    expect((await post(stranger, review)).body.code).toBe('REVIEW_NOT_ALLOWED')
    expect((await post(attendee, { rating: 6, comment: 'corto' })).body.details).toMatchObject({ rating: expect.any(String), comment: expect.any(String) })

    const created = await post(attendee, review)
    expect(created.status).toBe(201)
    expect(created.body.review).toMatchObject({ rating: 5, author: { name: 'Luis C.' }, mine: true, edited: false })
    expect(created.body.summary).toMatchObject({ avg: 5, count: 1 })
    expect((await post(attendee, review)).body.code).toBe('REVIEW_EXISTS')

    const publicList = await request(app).get(`/api/v1/events/${event._id}/reviews`)
    expect(publicList.body).toMatchObject({ total: 1, canReview: false, cannotReviewReason: 'Ingresá para calificar este evento.', myReview: null })
    const mine = await request(app).get(`/api/v1/events/${event._id}/reviews`).set(asUser(attendee))
    expect(mine.body).toMatchObject({ total: 0, myReview: { rating: 5 }, canReview: false, cannotReviewReason: null })

    const id = created.body.review._id
    const edited = await request(app).patch(`/api/v1/reviews/${id}`).set(asUser(attendee)).send({ rating: 3, comment: 'Bien, pero empezó tarde.' })
    expect(edited.body.summary.avg).toBe(3)
    expect((await request(app).patch(`/api/v1/reviews/${id}`).set(asUser(stranger)).send(review)).status).toBe(404)

    await Review.updateOne({ _id: id }, { $set: { hidden: true, hiddenReason: 'Lenguaje ofensivo', hiddenAt: new Date() } })
    expect((await request(app).patch(`/api/v1/reviews/${id}`).set(asUser(attendee)).send(review)).body.code).toBe('REVIEW_HIDDEN')
    expect((await request(app).get(`/api/v1/events/${event._id}/reviews`)).body.summary.count).toBe(0)

    const removed = await request(app).delete(`/api/v1/reviews/${id}`).set(asUser(attendee))
    expect(removed.status).toBe(200)
    expect(await Review.countDocuments({ event: event._id })).toBe(0)
  })
})

describe('Inicio del cliente, imágenes y reportes', () => {
  test('GET /me/feed: cambios en sus eventos, últimos espacios y eventos nuevos', async () => {
    const buyer = await createUser('attendee')
    const mine = await createEvent(organizer, category)
    await purchase(mine, buyer)
    await EventUpdate.create({ event: mine._id, kind: 'changed', fields: ['date'], message: 'Ahora es el sábado.' })
    const almostFull = await createEvent(organizer, category, { ticketTypes: [{ name: 'General', price: 1000, capacity: 20, available: 2 }] })

    const res = await request(app).get('/api/v1/me/feed').set(asUser(buyer))
    expect(res.status).toBe(200)
    expect(res.body.items[0]).toMatchObject({ type: 'changed', title: 'Cambio de fecha u hora', text: 'Ahora es el sábado.' })
    expect(res.body.items.find(i => i.type === 'few_spots' && i.event._id === String(almostFull._id))).toBeTruthy()
    expect(res.body.items.some(i => i.type === 'new')).toBe(true)
  })

  test('POST /files/upload-intent usa S3 y traduce los errores', async () => {
    storage.createUploadIntent.mockResolvedValueOnce({ uploadUrl: 'https://s3/put', fileUrl: 'https://s3/img.png' })
    const ok = await request(app).post('/api/v1/files/upload-intent').set(asUser(organizer)).send({ fileName: 'a.png', contentType: 'image/png', size: 1000 })
    expect(ok.body).toEqual({ uploadUrl: 'https://s3/put', fileUrl: 'https://s3/img.png' })

    storage.createUploadIntent.mockRejectedValueOnce(new Error('FILE_TOO_LARGE'))
    const big = await request(app).post('/api/v1/files/upload-intent').set(asUser(organizer)).send({ contentType: 'image/png', size: 9e6 })
    expect(big.status).toBe(400)
    expect(big.body.details.file).toBe('La imagen pesa más de 5 MB.')

    const client = await createUser('attendee')
    expect((await request(app).post('/api/v1/files/upload-intent').set(asUser(client)).send({})).status).toBe(403)
  })

  test('reportes: Express manda las filas a la Lambda y devuelve la URL firmada', async () => {
    const event = await createEvent(organizer, category)
    await purchase(event, await createUser('attendee', { name: 'Andrea Vargas' }), 2)
    reportes.generarReporte.mockResolvedValueOnce({ s3Key: 'reports/123-x.csv', fileName: 'x.csv' })

    const res = await request(app).post('/api/v1/reports').set(asUser(organizer))
      .send({ type: 'event-reservations', format: 'csv', eventId: String(event._id) })
    expect(res.status).toBe(202)

    const sent = reportes.generarReporte.mock.calls[0][0]
    expect(sent).toMatchObject({ type: 'event-reservations', format: 'csv', columns: expect.arrayContaining(['Reservación', 'Cliente', 'Total']) })
    expect(sent.rows[0]).toEqual(expect.arrayContaining(['Andrea Vargas', 'General', '2', 'Confirmada', 'Pagada']))

    const ready = await request(app).get(`/api/v1/reports/${res.body._id}`).set(asUser(organizer))
    expect(ready.body).toMatchObject({ status: 'ready', url: 'https://s3.example.com/reporte-firmado', fileName: expect.stringMatching(/\.csv$/) })
    expect((await request(app).get(`/api/v1/reports/${res.body._id}`).set(asUser(otherOrganizer))).status).toBe(404)
    expect((await request(app).get('/api/v1/reports').set(asUser(organizer))).body).toHaveLength(1)

    reportes.generarReporte.mockRejectedValueOnce(new Error('Lambda caída'))
    const failed = await request(app).post('/api/v1/reports').set(asUser(organizer)).send({ type: 'organizer-summary', format: 'pdf', period: 7 })
    expect((await request(app).get(`/api/v1/reports/${failed.body._id}`).set(asUser(organizer))).body.status).toBe('failed')

    const foreign = await request(app).post('/api/v1/reports').set(asUser(otherOrganizer))
      .send({ type: 'event-reservations', format: 'csv', eventId: String(event._id) })
    expect(foreign.status).toBe(404)
  })
})
