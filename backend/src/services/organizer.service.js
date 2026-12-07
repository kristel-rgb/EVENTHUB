const AppError = require('../utils/app-error')
const Event = require('../models/Event')
const Reservation = require('../models/Reservation')
const User = require('../models/User')
const { organizerScope } = require('../utils/organizer-scope')
const { shortName } = require('../utils/display')

const DAY = 86_400_000

/** GET /organizer/events/:id · Evento completo para el formulario de edición (con ventas por tipo) */
async function getOrganizerEvent(id, user) {
  const scope = organizerScope(user)
  const filter = { _id: id }
  if (scope) filter.organizer = scope
  const event = await Event.findOne(filter).populate('category', '_id name slug').lean()
  if (!event) throw new AppError(404, 'EVENT_NOT_FOUND', 'No se encontró el evento solicitado.')

  const [totals = {}] = await Reservation.aggregate([
    { $match: { event: event._id } },
    {
      $group: {
        _id: null,
        reserved: { $sum: { $cond: [{ $in: ['$status', ['confirmed', 'pending']] }, '$quantity', 0] } },
        attendees: { $sum: { $cond: [{ $eq: ['$status', 'confirmed'] }, '$quantity', 0] } },
        revenue: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'confirmed'] }, { $eq: ['$paymentStatus', 'paid'] }] }, '$total', 0] } },
      },
    },
  ])
  return {
    ...event,
    displayStatus: event.status === 'published' && event.date && new Date(event.date) <= new Date() ? 'finished' : event.status,
    reserved: totals.reserved || 0,
    attendees: totals.attendees || 0,
    revenue: totals.revenue || 0,
    ticketTypes: (event.ticketTypes || []).map(type => ({ ...type, sold: type.capacity - type.available })),
  }
}

/** GET /organizer/stats?period=7|30|90 · Resumen del organizador (API 2.7) */
async function getStats(period, user, requestedOrganizer) {
  const scope = organizerScope(user, requestedOrganizer)
  const now = Date.now()
  const start = now - period * DAY
  const prevStart = start - period * DAY

  const events = await Event.find(scope ? { organizer: scope } : {})
    .select('name date location status capacity availableSpots organizer')
    .lean()
  const eventIds = events.map(event => event._id)
  const byId = new Map(events.map(event => [String(event._id), event]))

  const confirmed = await Reservation.find({ event: { $in: eventIds }, status: 'confirmed' })
    .select('event quantity total createdAt').lean()
  const time = value => new Date(value).getTime()
  const reservedOf = (eventId, until = Infinity) => confirmed
    .filter(r => String(r.event) === String(eventId) && time(r.createdAt) <= until)
    .reduce((sum, r) => sum + r.quantity, 0)

  const active = events.filter(e => e.status === 'published' && e.date && time(e.date) > now)
    .sort((a, b) => time(a.date) - time(b.date))
  const capacity = active.reduce((sum, e) => sum + e.capacity, 0)
  const occupancyAt = until => (capacity
    ? Math.round((active.reduce((sum, e) => sum + reservedOf(e._id, until), 0) / capacity) * 100)
    : 0)

  // Agrupación: 7 días -> por día · 30 días -> cada 5 días · 90 días -> por semana
  const step = period === 7 ? 1 : period === 30 ? 5 : 7
  const bucketCount = Math.ceil(period / step)
  const bucketsFrom = from => Array.from({ length: bucketCount }, (_, i) => {
    const bucketStart = from + i * step * DAY
    const bucketEnd = Math.min(bucketStart + step * DAY, from + period * DAY)
    const inBucket = confirmed.filter(r => time(r.createdAt) > bucketStart && time(r.createdAt) <= bucketEnd)
    return {
      start: new Date(bucketStart).toISOString(),
      tickets: inBucket.reduce((sum, r) => sum + r.quantity, 0),
      revenue: inBucket.reduce((sum, r) => sum + r.total, 0),
      occupancy: occupancyAt(bucketEnd),
    }
  })
  const current = bucketsFrom(start)
  const previous = bucketsFrom(prevStart)
  const sum = (list, key) => list.reduce((total, bucket) => total + bucket[key], 0)

  // Avisos para la organización
  const alerts = []
  for (const event of active) {
    const occupancy = Math.round((reservedOf(event._id) / event.capacity) * 100)
    const daysLeft = Math.ceil((time(event.date) - now) / DAY)
    if (event.availableSpots === 0) alerts.push({ type: 'sold_out', eventId: String(event._id), title: `${event.name} está agotado`, message: 'Ya no quedan espacios disponibles.' })
    else if (occupancy >= 90) alerts.push({ type: 'almost_full', eventId: String(event._id), title: `${event.name} casi lleno`, message: `${occupancy} % · quedan ${event.availableSpots} espacios` })
    else if (daysLeft <= 21 && occupancy < 35) alerts.push({ type: 'low_sales', eventId: String(event._id), title: `${event.name} vende poco`, message: `${occupancy} % a ${daysLeft} días del evento` })
  }
  const drafts = events.filter(e => e.status === 'draft').length
  if (drafts) alerts.push({ type: 'drafts', eventId: null, title: `${drafts} ${drafts === 1 ? 'evento' : 'eventos'} en borrador`, message: 'Publicalos para empezar a vender.' })

  // Últimas reservas y cancelaciones (nombre abreviado por privacidad)
  const recent = await Reservation.find({ event: { $in: eventIds } })
    .sort({ createdAt: -1 }).limit(6).select('event user quantity status createdAt').lean()
  const people = await User.find({ _id: { $in: recent.map(r => r.user) } }).select('firstName lastName1 name').lean()
  const peopleById = new Map(people.map(person => [String(person._id), person]))

  const owner = scope ? await User.findById(scope).select('name').lean() : null
  const next = active[0]
  const revenueOf = eventId => confirmed.filter(r => String(r.event) === String(eventId)).reduce((total, r) => total + r.total, 0)

  return {
    period,
    organizerName: owner ? owner.name : (await User.findById(user._id).select('name').lean())?.name || '',
    kpis: {
      revenue: { value: sum(current, 'revenue'), previous: sum(previous, 'revenue'), series: current.map(b => b.revenue) },
      ticketsSold: { value: sum(current, 'tickets'), previous: sum(previous, 'tickets'), series: current.map(b => b.tickets) },
      occupancyRate: { value: occupancyAt(now), previous: occupancyAt(start), series: current.map(b => b.occupancy) },
      events: {
        active: active.length,
        draft: drafts,
        cancelled: events.filter(e => e.status === 'cancelled' && e.date && time(e.date) > now).length,
      },
    },
    nextEvent: next
      ? { _id: String(next._id), name: next.name, date: next.date, location: next.location, capacity: next.capacity, reserved: reservedOf(next._id) }
      : null,
    sales: {
      current: current.map(({ start: s, tickets, revenue }) => ({ start: s, tickets, revenue })),
      previous: previous.map(({ start: s, tickets, revenue }) => ({ start: s, tickets, revenue })),
    },
    alerts: alerts.slice(0, 4),
    recentActivity: recent.map(r => ({
      _id: String(r._id),
      type: r.status === 'cancelled' ? 'cancellation' : 'reservation',
      userName: shortName(peopleById.get(String(r.user))),
      quantity: r.quantity,
      eventId: String(r.event),
      eventName: byId.get(String(r.event))?.name || '',
      createdAt: r.createdAt,
    })),
    events: events
      .filter(e => (e.date && time(e.date) > now) || e.status === 'draft')
      .sort((a, b) => time(a.date || 8.64e15) - time(b.date || 8.64e15))
      .map(e => ({
        _id: String(e._id), name: e.name, date: e.date, status: e.status,
        capacity: e.capacity, reserved: reservedOf(e._id), revenue: revenueOf(e._id),
      })),
  }
}

module.exports = { getOrganizerEvent, getStats }
