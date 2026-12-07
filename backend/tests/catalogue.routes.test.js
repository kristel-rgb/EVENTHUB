const mongoose = require('mongoose')
const request = require('supertest')
const app = require('../src/app')
const Category = require('../src/models/Category')
const Event = require('../src/models/Event')
const Review = require('../src/models/Review')
const User = require('../src/models/User')
const { startMongoReplicaSet } = require('./helpers/mongo-replica-set')

let stopMongoReplicaSet
let admin
let organizer
let anotherOrganizer
let customer
let categories
let events

function createUser(name, username, role) {
  return User.create({
    name,
    username,
    firstName: name.split(' ')[0],
    lastName1: 'Prueba',
    email: `${username}@example.com`,
    role,
    passwordHash: 'test-password-hash',
  })
}

function createEvent({
  name,
  category,
  location,
  date,
  status = 'published',
  price = 10000,
  capacity = 100,
  available = 50,
  owner = organizer,
}) {
  return Event.create({
    name,
    description: 'Un evento de prueba para validar el catálogo público de EventHub.',
    category: category._id,
    location,
    date,
    status,
    organizer: owner._id,
    summary: `Disfruta de ${name} en Costa Rica.`,
    venueName: location.split(',')[0],
    city: location.split(',')[1].trim(),
    province: 'San José',
    contactEmail: owner.email,
    ticketTypes: [{ name: 'General', price, capacity, available }],
  })
}

beforeAll(async () => {
  stopMongoReplicaSet = await startMongoReplicaSet()
  await Promise.all([Category.init(), Event.init(), Review.init(), User.init()])
})

afterAll(async () => {
  await stopMongoReplicaSet()
})

beforeEach(async () => {
  await Promise.all([
    Review.deleteMany({}),
    Event.deleteMany({}),
    Category.deleteMany({}),
    User.deleteMany({}),
  ])
  admin = await createUser('Administradora', 'admin_catalogue', 'admin')
  organizer = await createUser('Organizador Uno', 'organizer_catalogue', 'organizer')
  anotherOrganizer = await createUser('Organizador Dos', 'organizer_other', 'organizer')
  customer = await createUser('Cliente Uno', 'customer_catalogue', 'attendee')
  categories = await Category.create([
    { name: 'Conciertos', slug: 'conciertos', order: 2 },
    { name: 'Teatro', slug: 'teatro', order: 1 },
  ])

  const now = Date.now()
  events = {}
  events.theatre = await createEvent({
    name: 'Teatro Nacional',
    category: categories[1],
    location: 'Teatro Nacional, San José',
    date: new Date(now + 86400000),
    price: 5000,
    capacity: 100,
    available: 90,
  })
  events.jazz = await createEvent({
    name: 'Jazz en el Café',
    category: categories[0],
    location: 'Jazz Café, San José',
    date: new Date(now + 2 * 86400000),
    price: 0,
    capacity: 100,
    available: 70,
  })
  events.rock = await createEvent({
    name: 'Rock en Pedregal',
    category: categories[0],
    location: 'Centro de Eventos Pedregal, Belén',
    date: new Date(now + 3 * 86400000),
    price: 10000,
    capacity: 100,
    available: 20,
  })
  events.family = await createEvent({
    name: 'Feria familiar',
    category: categories[1],
    location: 'Centro de Eventos Pedregal, Belén',
    date: new Date(now + 4 * 86400000),
    price: 14000,
    capacity: 100,
    available: 80,
  })
  events.draft = await createEvent({
    name: 'Borrador privado',
    category: categories[0],
    location: 'Teatro Nacional, San José',
    date: new Date(now + 5 * 86400000),
    status: 'draft',
  })
  events.cancelled = await createEvent({
    name: 'Evento cancelado',
    category: categories[0],
    location: 'Teatro Nacional, San José',
    date: new Date(now + 6 * 86400000),
    status: 'cancelled',
  })
  events.finished = await createEvent({
    name: 'Evento finalizado',
    category: categories[0],
    location: 'Teatro Nacional, San José',
    date: new Date(now - 86400000),
    status: 'finished',
  })
  await Review.create([
    { event: events.jazz._id, user: customer._id, rating: 5, comment: 'Una noche excelente.' },
    { event: events.jazz._id, user: admin._id, rating: 4, comment: 'Muy buen concierto.' },
    {
      event: events.jazz._id,
      user: anotherOrganizer._id,
      rating: 1,
      comment: 'Comentario oculto.',
      hidden: true,
    },
  ])
})

describe('catálogo público', () => {
  test('GET /categories lista las categorías por orden', async () => {
    const response = await request(app).get('/api/v1/categories')

    expect(response.status).toBe(200)
    expect(response.body.map(category => category.slug)).toEqual(['teatro', 'conciertos'])
  })

  test('GET /locations cuenta solo eventos publicados y futuros', async () => {
    const response = await request(app).get('/api/v1/locations')

    expect(response.status).toBe(200)
    expect(response.body).toEqual([
      { name: 'Centro de Eventos Pedregal, Belén', count: 2 },
      { name: 'Jazz Café, San José', count: 1 },
      { name: 'Teatro Nacional, San José', count: 1 },
    ])
  })

  test('GET /events lista futuros publicados con referencias pobladas y ratings visibles', async () => {
    const response = await request(app).get('/api/v1/events')

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ page: 1, limit: 12, total: 4, didYouMean: null })
    expect(response.body.items.map(event => event.name)).toEqual([
      'Teatro Nacional', 'Jazz en el Café', 'Rock en Pedregal', 'Feria familiar',
    ])
    expect(response.body.items[1]).toMatchObject({
      category: { name: 'Conciertos', slug: 'conciertos' },
      organizer: { name: 'Organizador Uno' },
      ratingAvg: 4.5,
      ratingCount: 2,
    })
    expect(response.body.items[1].organizer.email).toBeUndefined()
  })

  test('GET /events acepta q con tildes y busca nombres, lugares y categorías', async () => {
    const accentMatch = await request(app).get('/api/v1/events?q=cafe')
    const categoryMatch = await request(app).get('/api/v1/events?q=conciertos')

    expect(accentMatch.body.items.map(event => event._id)).toContain(String(events.jazz._id))
    expect(categoryMatch.body.total).toBe(2)
  })

  test('GET /events filtra por category slug y por rangos from/to', async () => {
    const byCategory = await request(app).get('/api/v1/events?category=conciertos')
    const from = events.jazz.date.toISOString()
    const to = events.rock.date.toISOString()
    const byRange = await request(app).get(`/api/v1/events?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)

    expect(byCategory.body.items.map(event => event.name)).toEqual(['Jazz en el Café', 'Rock en Pedregal'])
    expect(byRange.body.items.map(event => event.name)).toEqual(['Jazz en el Café', 'Rock en Pedregal'])
  })

  test('GET /events filtra por precio gratis/pagado y ubicación exacta', async () => {
    const free = await request(app).get('/api/v1/events?price=free')
    const paid = await request(app).get('/api/v1/events?price=paid')
    const location = await request(app).get('/api/v1/events?location=Jazz%20Caf%C3%A9%2C%20San%20Jos%C3%A9')

    expect(free.body.items.map(event => event.name)).toEqual(['Jazz en el Café'])
    expect(paid.body.total).toBe(3)
    expect(location.body.items.map(event => event.name)).toEqual(['Jazz en el Café'])
  })

  test('GET /events ordena por fecha, precio y popularidad', async () => {
    const priceAsc = await request(app).get('/api/v1/events?sort=price_asc')
    const priceDesc = await request(app).get('/api/v1/events?sort=price_desc')
    const popular = await request(app).get('/api/v1/events?sort=popular')

    expect(priceAsc.body.items.map(event => event.name)).toEqual([
      'Jazz en el Café', 'Teatro Nacional', 'Rock en Pedregal', 'Feria familiar',
    ])
    expect(priceDesc.body.items[0].name).toBe('Feria familiar')
    expect(popular.body.items[0].name).toBe('Rock en Pedregal')
  })

  test('GET /events pagina con valores predeterminados y aplica el límite máximo', async () => {
    const firstPage = await request(app).get('/api/v1/events?limit=2')
    const secondPage = await request(app).get('/api/v1/events?page=2&limit=2')
    const capped = await request(app).get('/api/v1/events?limit=100')

    expect(firstPage.body).toMatchObject({ page: 1, limit: 2, total: 4 })
    expect(firstPage.body.items).toHaveLength(2)
    expect(secondPage.body.items).toHaveLength(2)
    expect(capped.status).toBe(400)
    expect(capped.body).toMatchObject({ code: 'INVALID_QUERY', details: { limit: expect.any(String) } })
  })

  test('GET /events valida filtros numéricos, fechas y opciones', async () => {
    const response = await request(app).get('/api/v1/events?page=0&from=ayer&price=cheap&sort=latest')

    expect(response.status).toBe(400)
    expect(response.body.code).toBe('INVALID_QUERY')
    expect(response.body.details).toEqual(expect.objectContaining({
      page: expect.any(String),
      from: expect.any(String),
      price: expect.any(String),
      sort: expect.any(String),
    }))
  })

  test('GET /events rechaza fechas ISO imposibles', async () => {
    const response = await request(app).get('/api/v1/events?from=2026-02-30')

    expect(response.status).toBe(400)
    expect(response.body.details.from).toBeDefined()
  })

  test('GET /events devuelve arreglo vacío y didYouMean null sin resultados ni sugerencia', async () => {
    const response = await request(app).get('/api/v1/events?q=xyzzy')

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ items: [], total: 0, didYouMean: null })
  })

  test.each([
    ['jass', 'jazz', 'Jazz en el Café'],
    ['rok', 'rock', 'Rock en Pedregal'],
    ['pedregla', 'pedregal', 'Rock en Pedregal'],
    ['tetro nacional', 'teatro nacional', 'Teatro Nacional'],
  ])('GET /events sugiere %s → %s y devuelve resultados corregidos', async (query, suggestion, eventName) => {
    const response = await request(app).get(`/api/v1/events?q=${encodeURIComponent(query)}`)

    expect(response.status).toBe(200)
    expect(response.body.didYouMean).toBe(suggestion)
    expect(response.body.items.map(event => event.name)).toContain(eventName)
  })

  test('GET /events/:id devuelve detalles, categorías, organizador y promedio visible', async () => {
    const response = await request(app).get(`/api/v1/events/${events.jazz._id}`)

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({
      name: 'Jazz en el Café',
      status: 'published',
      category: { slug: 'conciertos' },
      organizer: { name: 'Organizador Uno' },
      ratingAvg: 4.5,
      ratingCount: 2,
    })
  })

  test.each(['cancelled', 'finished'])('GET /events/:id permite eventos %s', async status => {
    const response = await request(app).get(`/api/v1/events/${events[status]._id}`)
    expect(response.status).toBe(200)
    expect(response.body.status).toBe(status)
  })

  test('GET /events/:id valida ObjectId y devuelve 404 para inexistentes y borradores', async () => {
    const invalid = await request(app).get('/api/v1/events/not-an-object-id')
    const missing = await request(app).get(`/api/v1/events/${new mongoose.Types.ObjectId()}`)
    const draft = await request(app).get(`/api/v1/events/${events.draft._id}`)

    expect(invalid.status).toBe(400)
    expect(invalid.body.code).toBe('INVALID_ID')
    expect(missing.status).toBe(404)
    expect(missing.body.code).toBe('EVENT_NOT_FOUND')
    expect(draft.status).toBe(404)
  })

  test('GET /events/:id?preview=1 requiere sesión y restringe el borrador a su dueño o admin', async () => {
    const url = `/api/v1/events/${events.draft._id}?preview=1`
    const anonymous = await request(app).get(url)
    const otherUser = await request(app)
      .get(url)
      .set('x-test-user-id', String(anotherOrganizer._id))
      .set('x-test-user-role', 'organizer')
    const owner = await request(app)
      .get(url)
      .set('x-test-user-id', String(organizer._id))
      .set('x-test-user-role', 'organizer')
    const adminPreview = await request(app)
      .get(url)
      .set('x-test-user-id', String(admin._id))
      .set('x-test-user-role', 'admin')

    expect(anonymous.status).toBe(401)
    expect(otherUser.status).toBe(404)
    expect(owner.status).toBe(200)
    expect(owner.body.status).toBe('draft')
    expect(adminPreview.status).toBe(200)
  })

  test('GET /events/:id?preview=1 devuelve 404 para otra cuenta aun si el evento existe', async () => {
    const response = await request(app)
      .get(`/api/v1/events/${events.jazz._id}?preview=1`)
      .set('x-test-user-id', String(customer._id))
      .set('x-test-user-role', 'attendee')

    expect(response.status).toBe(404)
  })
})
