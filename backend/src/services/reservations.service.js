const mongoose = require('mongoose')
const AppError = require('../utils/app-error')
const repository = require('../repositories/reservations.repository')
const Event = require('../models/Event')
const User = require('../models/User')
const notifications = require('./notifications.service')
const { organizerScope } = require('../utils/organizer-scope')
const { maskEmail, reservationCode, accentInsensitiveRegex } = require('../utils/display')
const { normalizeTicketCode } = require('../utils/ticket-qr')

const RESEND_WAIT_MS = 60_000
// Hasta cuántas horas antes del evento puede cancelar el cliente (null = nunca)
const POLICY_HOURS = { until_start: 0, '24h': 24, '48h': 48, '7d': 168, none: null }
const POLICY_TEXT = { until_start: 'el inicio del evento', '24h': '24 horas antes', '48h': '48 horas antes', '7d': '7 días antes' }

const fail = (status, code, message, details = null) => new AppError(status, code, message, details)
const notFoundReservation = () => fail(404, 'RESERVATION_NOT_FOUND', 'No encontramos esa reservación.')
const notFoundEvent = () => fail(404, 'EVENT_NOT_FOUND', 'No se encontró el evento solicitado.')

function isProfileComplete(user) {
  return Boolean(user.idType && user.idNumber && user.phone && user.birthDate && user.address?.province && user.address?.canton)
}

// ---------- Reglas ----------

/** Motivo por el que no se puede cancelar (null = se puede). El cliente además respeta la política del evento. */
function cancelBlock(reservation, event, ticketsUsed, by, now = new Date()) {
  if (reservation.status === 'cancelled') return { code: 'RESERVATION_ALREADY_CANCELLED', message: 'Esta reservación ya está cancelada.' }
  if (new Date(event.date) <= now) return { code: 'EVENT_FINISHED', message: 'El evento ya ocurrió: la reservación no se puede cancelar.' }
  if (by === 'customer' && reservation.status === 'confirmed') {
    const hours = POLICY_HOURS[event.cancellationPolicy]
    if (hours === null || hours === undefined) return { code: 'CANCELLATION_NOT_ALLOWED', message: 'Este evento no permite cancelar entradas.' }
    if (new Date(event.date) - now < hours * 3_600_000) {
      return { code: 'CANCELLATION_WINDOW_CLOSED', message: `Este evento permite cancelar solo hasta ${POLICY_TEXT[event.cancellationPolicy]}.` }
    }
  }
  if (ticketsUsed > 0) return { code: 'TICKETS_ALREADY_USED', message: 'Alguna entrada ya se usó: la reservación no se puede cancelar.' }
  return null
}

function resendBlock(reservation, event, now = new Date()) {
  if (reservation.status !== 'confirmed') return { code: 'RESERVATION_NOT_CONFIRMED', message: 'Solo se pueden reenviar las entradas de reservaciones confirmadas.' }
  if (new Date(event.date) <= now) return { code: 'EVENT_FINISHED', message: 'El evento ya ocurrió.' }
  return null
}

// ---------- Vistas (forma exacta que lee el frontend) ----------

function eventView(event) {
  return {
    _id: String(event._id),
    name: event.name,
    date: event.date,
    location: event.location,
    status: event.status,
    category: event.category || null,
  }
}

function reservationView(reservation, { event, customer, ticketsUsed = 0, full = false, by = 'organizer', tickets = [] }) {
  const view = {
    _id: String(reservation._id),
    code: reservationCode(reservation._id),
    quantity: reservation.quantity,
    ticketTypeName: reservation.ticketTypeName,
    unitPrice: reservation.unitPrice,
    total: reservation.total,
    status: reservation.status,
    paymentStatus: reservation.paymentStatus,
    paymentRef: reservation.paymentRef || null,
    paidAt: reservation.paidAt || null,
    expiresAt: reservation.expiresAt || null,
    cancelledAt: reservation.cancelledAt || null,
    cancelledBy: reservation.cancelledBy || null,
    ticketsSentAt: reservation.ticketsSentAt || null,
    createdAt: reservation.createdAt,
    ticketsUsed,
    canCancel: !cancelBlock(reservation, event, ticketsUsed, by),
    canResend: !resendBlock(reservation, event),
    event: eventView(event),
    customer: full
      ? { _id: String(customer._id), name: customer.name, email: customer.email, phone: customer.phone || null }
      : { _id: String(customer._id), name: customer.name, email: maskEmail(customer.email) },
  }
  if (full) view.tickets = tickets.map(ticket => ({ _id: String(ticket._id), code: ticket.code, status: ticket.status, usedAt: ticket.usedAt || null }))
  return view
}

/** Arma las vistas de varias reservaciones con 3 consultas (eventos, clientes, entradas usadas) */
async function buildViews(reservations, by) {
  if (!reservations.length) return []
  const [events, users, used] = await Promise.all([
    repository.findEventsByIds([...new Set(reservations.map(r => String(r.event)))]),
    repository.findUsersByIds([...new Set(reservations.map(r => String(r.user)))]),
    repository.usedTicketsByReservation(reservations.map(r => r._id)),
  ])
  const eventsById = new Map(events.map(e => [String(e._id), e]))
  const usersById = new Map(users.map(u => [String(u._id), u]))
  return reservations.map(r => reservationView(r, {
    event: eventsById.get(String(r.event)),
    customer: usersById.get(String(r.user)) || { _id: r.user, name: 'Cliente', email: '' },
    ticketsUsed: used.get(String(r._id)) || 0,
    by,
  }))
}

// ---------- Comprar ----------

async function reserve(eventId, input, authUser) {
  if (authUser.role === 'organizer') throw fail(403, 'FORBIDDEN', 'Las cuentas de organización no compran entradas.')

  const event = await Event.findById(eventId).lean()
  if (!event || event.status === 'draft') throw notFoundEvent()
  if (event.status !== 'published') throw fail(409, 'EVENT_NOT_AVAILABLE', 'Este evento no está disponible para reservar.')
  const now = new Date()
  if (!event.date || new Date(event.date) <= now) throw fail(409, 'EVENT_FINISHED', 'Este evento ya finalizó.')

  const user = await User.findById(authUser._id).lean()
  if (!user) throw fail(401, 'UNAUTHORIZED', 'Debés iniciar sesión.')
  if (!isProfileComplete(user)) throw fail(403, 'PROFILE_INCOMPLETE', 'Completá tu perfil para comprar entradas.')

  const types = event.ticketTypes || []
  const type = input.ticketType
    ? types.find(t => String(t._id) === String(input.ticketType))
    : (types.length === 1 ? types[0] : null)
  if (!type) throw fail(400, 'INVALID_TICKET_TYPE', 'Elegí un tipo de entrada.')

  const max = event.maxPerPurchase || 10
  const quantity = input.quantity
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > max) {
    throw fail(400, 'INVALID_QUANTITY', `La cantidad debe estar entre 1 y ${max}.`)
  }

  let result = null
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      result = await repository.purchase({
        eventId: event._id, ticketTypeId: type._id, quantity, user, unitPrice: type.price, ticketTypeName: type.name, now,
      })
      break
    } catch (error) {
      // Choque (muy raro) de código de entrada repetido: se intenta de nuevo con códigos nuevos
      if (error.code === 11000 && error.keyPattern?.code && attempt < 2) continue
      throw error
    }
  }

  if (!result) {
    // No se aplicó el descuento: ver por qué (otra persona compró antes, o cambió el evento)
    const fresh = await Event.findById(event._id).lean()
    if (!fresh || fresh.status !== 'published') throw fail(409, 'EVENT_NOT_AVAILABLE', 'Este evento no está disponible para reservar.')
    const freshType = (fresh.ticketTypes || []).find(t => String(t._id) === String(type._id))
    const left = freshType ? freshType.available : 0
    throw fail(409, 'NOT_ENOUGH_SPOTS', left ? `Solo quedan ${left} entradas ${type.name}.` : `Las entradas ${type.name} se agotaron.`)
  }

  const { reservation, tickets } = result
  await notifications.sendTickets(user, event, tickets.map(ticket => ticket.code))

  return {
    reservation: {
      _id: String(reservation._id),
      quantity: reservation.quantity,
      total: reservation.total,
      ticketTypeName: reservation.ticketTypeName,
      status: reservation.status,
      paymentStatus: reservation.paymentStatus,
      createdAt: reservation.createdAt,
      event: { _id: String(event._id), name: event.name },
      user: { _id: String(user._id), name: user.name },
    },
    tickets: tickets.map(ticket => ({ _id: String(ticket._id), code: ticket.code })),
  }
}

// ---------- Cliente ----------

async function myTickets(authUser) {
  const tickets = await repository.findTicketsOfUser(authUser._id)
  if (!tickets.length) return []
  const reservationIds = [...new Set(tickets.map(t => String(t.reservation)))]
  const [reservations, events, used, holder] = await Promise.all([
    Promise.all(reservationIds.map(id => repository.findReservationById(id))),
    repository.findEventsByIds([...new Set(tickets.map(t => String(t.event)))]),
    repository.usedTicketsByReservation(reservationIds),
    User.findById(authUser._id).select('name').lean(),
  ])
  const reservationsById = new Map(reservations.filter(Boolean).map(r => [String(r._id), r]))
  const eventsById = new Map(events.map(e => [String(e._id), e]))

  return tickets
    .filter(t => reservationsById.has(String(t.reservation)) && eventsById.has(String(t.event)))
    .map((ticket) => {
      const reservation = reservationsById.get(String(ticket.reservation))
      const event = eventsById.get(String(ticket.event))
      const block = cancelBlock(reservation, event, used.get(String(reservation._id)) || 0, 'customer')
      return {
        _id: String(ticket._id),
        code: ticket.code,
        status: ticket.status,
        usedAt: ticket.usedAt || null,
        qrValue: ticket.qrValue,
        createdAt: ticket.createdAt,
        event: { ...eventView(event), imageUrl: event.imageUrl || null },
        reservation: {
          _id: String(reservation._id),
          quantity: reservation.quantity,
          createdAt: reservation.createdAt,
          ticketTypeName: reservation.ticketTypeName,
          canCancel: !block,
          cancelBlockedReason: block ? block.message : null,
        },
        holder: { _id: String(authUser._id), name: holder ? holder.name : '' },
      }
    })
    .sort((a, b) => new Date(a.event.date) - new Date(b.event.date) || a.code.localeCompare(b.code))
}

async function myReservations(authUser, status) {
  const reservations = await repository.findReservationsOfUser(authUser._id, status)
  return buildViews(reservations, 'customer')
}

async function findMine(id, authUser) {
  const reservation = mongoose.isObjectIdOrHexString(id) ? await repository.findReservationById(id) : null
  if (!reservation || String(reservation.user) !== String(authUser._id)) throw notFoundReservation()
  return reservation
}

// ---------- Organizador ----------

/** La reservación debe ser de un evento de la organización (el Super Admin ve todas). Si no, 404. */
async function findForOrganizer(id, authUser) {
  const reservation = mongoose.isObjectIdOrHexString(id) ? await repository.findReservationById(id) : null
  if (!reservation) throw notFoundReservation()
  if (authUser.role !== 'admin') {
    const event = await Event.findById(reservation.event).select('organizer').lean()
    if (!event || String(event.organizer) !== String(authUser._id)) throw notFoundReservation()
  }
  return reservation
}

async function organizerList(query, authUser) {
  const scope = organizerScope(authUser, query.organizer)
  const mine = await repository.findEventIdsOfOrganizer(scope)
  if (query.event && !mine.some(e => String(e._id) === query.event)) throw notFoundEvent()
  const scoped = query.event ? mine.filter(e => String(e._id) === query.event) : mine
  const eventIds = scoped.map(e => e._id)

  let search = null
  if (query.q) {
    const code = /^eh[-\s]?\d+$/i.test(query.q) ? normalizeTicketCode(query.q) : null
    search = {
      regex: accentInsensitiveRegex(query.q),
      reservationIds: code ? await repository.reservationIdsByTicketCode(code) : [],
    }
  }

  const weekAgo = new Date(Date.now() - 7 * 86_400_000)
  const [result, summary] = await Promise.all([
    repository.listForOrganizer({ eventIds, status: query.status, search, sort: query.sort, page: query.page, limit: query.limit }),
    repository.summaryForOrganizer(eventIds, weekAgo),
  ])

  const counts = { all: 0, confirmed: 0, pending: 0, cancelled: 0 }
  for (const row of result.counts || []) {
    if (row._id in counts) counts[row._id] = row.count
    counts.all += row.count
  }

  return {
    items: await buildViews(result.items || [], 'organizer'),
    page: query.page,
    limit: query.limit,
    total: result.total && result.total[0] ? result.total[0].count : 0,
    counts,
    summary: {
      reservations: summary.reservations || 0,
      newThisWeek: summary.newThisWeek || 0,
      ticketsSold: summary.ticketsSold || 0,
      ticketsPending: summary.ticketsPending || 0,
      capacity: scoped.reduce((sum, e) => sum + (e.capacity || 0), 0),
      revenue: summary.revenue || 0,
      checkedIn: summary.checkedIn || 0,
      unitPrice: query.event && scoped[0] ? scoped[0].price : null,
    },
  }
}

async function organizerDetail(id, authUser) {
  const reservation = await findForOrganizer(id, authUser)
  const [events, users, tickets] = await Promise.all([
    repository.findEventsByIds([reservation.event]),
    repository.findUsersByIds([reservation.user]),
    repository.findTicketsOfReservation(reservation._id),
  ])
  const ticketsUsed = tickets.filter(t => t.status === 'used').length
  return reservationView(reservation, { event: events[0], customer: users[0], ticketsUsed, full: true, tickets })
}

// ---------- Cancelar y reenviar (los dos lados) ----------

async function doCancel(reservation, by) {
  const [event] = await repository.findEventsByIds([reservation.event])
  const used = await repository.usedTicketsByReservation([reservation._id])
  const block = cancelBlock(reservation, event, used.get(String(reservation._id)) || 0, by)
  if (block) throw fail(409, block.code, block.message)

  const cancelled = await repository.cancel(reservation._id, by, new Date())
  if (!cancelled) throw fail(409, 'RESERVATION_ALREADY_CANCELLED', 'Esta reservación ya está cancelada.')

  const [customer] = await repository.findUsersByIds([cancelled.user])
  if (customer) {
    const reason = by === 'customer' ? 'La cancelaste desde tu cuenta.' : 'La canceló la organización del evento.'
    await notifications.sendCancellation(customer, event, reason)
  }
  const tickets = by === 'organizer' ? await repository.findTicketsOfReservation(cancelled._id) : []
  return reservationView(cancelled.toObject(), { event, customer, ticketsUsed: 0, full: by === 'organizer', by, tickets })
}

async function doResend(reservation) {
  const [event] = await repository.findEventsByIds([reservation.event])
  const block = resendBlock(reservation, event)
  if (block) throw fail(409, block.code, block.message)
  const last = reservation.ticketsSentAt ? new Date(reservation.ticketsSentAt).getTime() : 0
  if (Date.now() - last < RESEND_WAIT_MS) {
    throw fail(429, 'RESEND_TOO_SOON', 'Las entradas se acaban de enviar. Esperá un minuto antes de volver a intentarlo.')
  }
  const [customer] = await repository.findUsersByIds([reservation.user])
  const tickets = await repository.findTicketsOfReservation(reservation._id)
  const sent = await notifications.sendTickets(customer, event, tickets.filter(t => t.status !== 'cancelled').map(t => t.code))
  if (!sent) throw fail(502, 'EMAIL_NOT_SENT', 'No pudimos enviar el correo. Intentá de nuevo en unos minutos.')
  const now = new Date()
  await repository.markTicketsSent(reservation._id, now)
  return { sentTo: maskEmail(customer.email), sentAt: now }
}

module.exports = {
  cancelBlock,
  isProfileComplete,
  myReservations,
  myTickets,
  organizerDetail,
  organizerList,
  reserve,
  cancelMine: async (id, user) => doCancel(await findMine(id, user), 'customer'),
  resendMine: async (id, user) => doResend(await findMine(id, user)),
  cancelForOrganizer: async (id, user) => doCancel(await findForOrganizer(id, user), 'organizer'),
  resendForOrganizer: async (id, user) => doResend(await findForOrganizer(id, user)),
}
