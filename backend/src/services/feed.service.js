// Novedades del inicio del cliente (API 2.15): cambios en sus eventos, últimos espacios y eventos nuevos
const Category = require('../models/Category')
const Event = require('../models/Event')
const EventUpdate = require('../models/EventUpdate')
const Reservation = require('../models/Reservation')

const DAY = 86_400_000

function eventCard(event, categoriesById) {
  return {
    _id: String(event._id),
    name: event.name,
    date: event.date,
    location: event.location,
    imageUrl: event.imageUrl || null,
    capacity: event.capacity,
    availableSpots: event.availableSpots,
    status: event.status,
    category: categoriesById.get(String(event.category)) || null,
  }
}

async function feedFor(userId) {
  const now = Date.now()
  const [mine, categories] = await Promise.all([
    Reservation.find({ user: userId }).select('event status').lean(),
    Category.find({}, '_id name slug').lean(),
  ])
  const categoriesById = new Map(categories.map(c => [String(c._id), { _id: String(c._id), name: c.name, slug: c.slug }]))
  const myEventIds = [...new Set(mine.map(r => String(r.event)))]
  const activeEventIds = new Set(mine.filter(r => r.status !== 'cancelled').map(r => String(r.event)))
  const myEvents = await Event.find({ _id: { $in: myEventIds } }).lean()
  const myEventsById = new Map(myEvents.map(e => [String(e._id), e]))

  // Categorías que más compra (para recomendar)
  const categoryCount = new Map()
  for (const reservation of mine) {
    const category = myEventsById.get(String(reservation.event))?.category
    if (category) categoryCount.set(String(category), (categoryCount.get(String(category)) || 0) + 1)
  }
  const favorites = new Set([...categoryCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id))

  // 1. Cambios en eventos a los que va (últimos 30 días); las cancelaciones también si ya se canceló su reservación
  const updates = (await EventUpdate.find({ event: { $in: myEventIds }, createdAt: { $gte: new Date(now - 30 * DAY) } })
    .sort({ createdAt: -1 }).lean())
    .filter(u => (u.kind === 'cancelled' ? true : activeEventIds.has(String(u.event))))
    .filter(u => myEventsById.has(String(u.event)))
    .map(u => ({
      _id: String(u._id),
      type: u.kind,
      createdAt: u.createdAt,
      event: eventCard(myEventsById.get(String(u.event)), categoriesById),
      title: u.kind === 'cancelled'
        ? 'Evento cancelado'
        : u.fields.includes('venue') && !u.fields.includes('date') ? 'Cambio en el lugar' : 'Cambio de fecha u hora',
      text: u.message,
    }))

  // Próximos eventos publicados a los que todavía no va
  const upcoming = await Event.find({
    status: 'published',
    date: { $gt: new Date(now) },
    _id: { $nin: myEventIds },
  }).select('name date location imageUrl capacity availableSpots status category createdAt').lean()
  const score = event => (favorites.has(String(event.category)) ? 1 : 0)

  // 2. Últimos espacios (85 % o más vendido), primero los de sus categorías
  const fewSpots = upcoming
    .filter(e => e.capacity > 0 && e.availableSpots > 0 && (e.capacity - e.availableSpots) / e.capacity >= 0.85)
    .sort((a, b) => score(b) - score(a) || a.availableSpots - b.availableSpots)
    .slice(0, 2)
    .map(e => ({
      _id: `few-${e._id}`,
      type: 'few_spots',
      createdAt: new Date(now).toISOString(),
      event: eventCard(e, categoriesById),
      title: 'Últimos espacios',
      text: e.availableSpots === 1 ? 'Queda 1 espacio.' : `Quedan ${e.availableSpots} espacios.`,
    }))

  // 3. Recién publicados (últimas 3 semanas) en sus categorías; si no tiene historial, de cualquiera
  const recent = upcoming.filter(e => now - new Date(e.createdAt).getTime() < 21 * DAY)
  const pool = favorites.size ? recent.filter(e => favorites.has(String(e.category))) : recent
  const fresh = (pool.length ? pool : recent)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 3)
    .map(e => ({
      _id: `new-${e._id}`,
      type: 'new',
      createdAt: e.createdAt,
      event: eventCard(e, categoriesById),
      title: 'Nuevo evento',
      text: `${categoriesById.get(String(e.category))?.name || 'Evento'} · publicado hace ${Math.max(1, Math.round((now - new Date(e.createdAt).getTime()) / DAY))} días.`,
    }))

  return { items: [...updates, ...fewSpots, ...fresh] }
}

module.exports = { feedFor }
