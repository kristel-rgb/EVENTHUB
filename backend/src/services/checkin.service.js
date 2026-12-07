const mongoose = require('mongoose')
const AppError = require('../utils/app-error')
const Event = require('../models/Event')
const Reservation = require('../models/Reservation')
const Ticket = require('../models/Ticket')
const User = require('../models/User')
const { organizerScope } = require('../utils/organizer-scope')
const { reservationCode } = require('../utils/display')
const { readQrValue, normalizeTicketCode } = require('../utils/ticket-qr')

const UNDO_WINDOW_MS = 2 * 60_000
const HOUR = 3_600_000
// La tarea programada marca "finished" los eventos que ya empezaron; igual se siguen validando en la puerta
const DOOR_STATUSES = ['published', 'finished']

const fail = (status, code, message, details = null) => new AppError(status, code, message, details)

async function ownEvent(eventId, user) {
  if (!mongoose.isObjectIdOrHexString(eventId)) throw fail(404, 'EVENT_NOT_FOUND', 'No se encontró el evento solicitado.')
  const scope = organizerScope(user)
  const filter = { _id: eventId }
  if (scope) filter.organizer = scope
  const event = await Event.findOne(filter).select('name date location status doorsOpenMinutes').lean()
  if (!event) throw fail(404, 'EVENT_NOT_FOUND', 'No se encontró el evento solicitado.')
  return event
}

async function counts(eventId) {
  const [sold, checkedIn] = await Promise.all([
    Ticket.countDocuments({ event: eventId, status: { $ne: 'cancelled' } }),
    Ticket.countDocuments({ event: eventId, status: 'used' }),
  ])
  return { sold, checkedIn }
}

/** Lo que muestra la pantalla de cada entrada escaneada */
async function scanView(ticket, viewerId, cache = {}) {
  const reservation = cache.reservation || await Reservation.findById(ticket.reservation).select('ticketTypeName paymentStatus').lean()
  const holder = cache.holder || await User.findById(ticket.user).select('name').lean()
  const siblings = cache.siblings || await Ticket.find({ reservation: ticket.reservation }).select('_id').sort({ _id: 1 }).lean()
  const usedAt = ticket.usedAt ? new Date(ticket.usedAt) : null
  return {
    ticket: {
      _id: String(ticket._id),
      code: ticket.code,
      position: { n: siblings.findIndex(s => String(s._id) === String(ticket._id)) + 1, of: siblings.length },
      typeName: reservation ? reservation.ticketTypeName : '',
    },
    holder: { name: holder ? holder.name : '' },
    reservation: { code: reservationCode(ticket.reservation), paymentStatus: reservation ? reservation.paymentStatus : null },
    usedAt,
    gate: ticket.gate || null,
    canUndo: ticket.status === 'used' && String(ticket.validatedBy) === String(viewerId)
      && Boolean(usedAt) && Date.now() - usedAt.getTime() < UNDO_WINDOW_MS,
  }
}

async function reject(status, code, message, ticket, viewerId, extra = {}) {
  const details = ticket ? { ...(await scanView(ticket, viewerId)), ...extra } : extra
  return fail(status, code, message, details)
}

/** Eventos que se pueden validar: desde 7 días antes hasta 12 horas después del inicio */
async function checkinEvents(user, requestedOrganizer) {
  const now = Date.now()
  const scope = organizerScope(user, requestedOrganizer)
  const filter = {
    status: { $in: DOOR_STATUSES },
    date: { $gte: new Date(now - 12 * HOUR), $lte: new Date(now + 7 * 24 * HOUR) },
  }
  if (scope) filter.organizer = scope
  const events = await Event.find(filter).select('name date doorsOpenMinutes location').sort({ date: 1 }).lean()
  return Promise.all(events.map(async event => ({
    _id: String(event._id),
    name: event.name,
    date: event.date,
    doorsOpenMinutes: event.doorsOpenMinutes,
    location: event.location,
    ...(await counts(event._id)),
  })))
}

async function status(eventId, user) {
  const event = await ownEvent(eventId, user)
  const recentTickets = await Ticket.find({ event: event._id, status: 'used', usedAt: { $ne: null } })
    .sort({ usedAt: -1 }).limit(15).lean()
  return {
    event: { _id: String(event._id), name: event.name, date: event.date, location: event.location },
    ...(await counts(event._id)),
    recent: await Promise.all(recentTickets.map(ticket => scanView(ticket, user._id))),
  }
}

/** Busca la entrada por el QR (con firma) o por el código escrito a mano */
async function findTicket({ qrValue, code }) {
  if (qrValue) {
    const id = readQrValue(qrValue)
    return id ? Ticket.findById(id).lean() : null
  }
  const normalized = normalizeTicketCode(code)
  return normalized ? Ticket.findOne({ code: normalized }).lean() : null
}

async function validate(input, user) {
  const event = await ownEvent(input.event, user)
  if (event.status === 'cancelled') throw await reject(409, 'EVENT_CANCELLED', 'Este evento fue cancelado.', null, user._id)

  const ticket = await findTicket(input)
  if (!ticket) throw await reject(404, 'TICKET_INVALID', 'Este código no corresponde a ninguna entrada de EventHub.', null, user._id)
  if (String(ticket.event) !== String(event._id)) {
    const other = await Event.findById(ticket.event).select('name').lean()
    throw await reject(409, 'TICKET_WRONG_EVENT', `Esta entrada es de otro evento: «${other ? other.name : 'otro'}».`, ticket, user._id, { eventName: other ? other.name : null })
  }
  const reservation = await Reservation.findById(ticket.reservation).select('status').lean()
  if (ticket.status === 'cancelled' || !reservation || reservation.status === 'cancelled') {
    throw await reject(409, 'TICKET_CANCELLED', 'Esta entrada fue cancelada.', ticket, user._id)
  }
  if (reservation.status === 'pending') throw await reject(409, 'TICKET_PAYMENT_PENDING', 'El pago de esta entrada todavía no se confirmó.', ticket, user._id)

  // Operación atómica: solo pasa de "active" a "used" una vez, aunque dos puertas la escaneen a la vez
  const used = await Ticket.findOneAndUpdate(
    { _id: ticket._id, status: 'active' },
    { $set: { status: 'used', usedAt: new Date(), validatedBy: user._id, gate: input.gate || null } },
    { new: true },
  ).lean()
  if (!used) {
    const current = await Ticket.findById(ticket._id).lean()
    throw await reject(409, 'TICKET_ALREADY_USED', 'Esta entrada ya se usó.', current, user._id)
  }
  return { result: 'valid', ...(await scanView(used, user._id)), ...(await counts(event._id)) }
}

async function undo(ticketId, user) {
  const ticket = mongoose.isObjectIdOrHexString(ticketId) ? await Ticket.findById(ticketId).lean() : null
  if (!ticket) throw fail(404, 'TICKET_INVALID', 'No encontramos esa entrada.')
  await ownEvent(ticket.event, user)
  if (ticket.status !== 'used' || !ticket.usedAt) throw fail(409, 'TICKET_NOT_USED', 'Esta entrada no está validada.')
  if (String(ticket.validatedBy) !== String(user._id)) throw fail(403, 'FORBIDDEN', 'Solo quien validó la entrada puede deshacerlo.')
  if (Date.now() - new Date(ticket.usedAt).getTime() > UNDO_WINDOW_MS) throw fail(409, 'UNDO_EXPIRED', 'Pasaron más de 2 minutos: ya no se puede deshacer.')

  const reverted = await Ticket.findOneAndUpdate(
    { _id: ticket._id, status: 'used', validatedBy: user._id },
    { $set: { status: 'active', usedAt: null, validatedBy: null, gate: null } },
    { new: true },
  ).lean()
  if (!reverted) throw fail(409, 'TICKET_NOT_USED', 'Esta entrada no está validada.')
  return { ticketId: String(ticket._id), ...(await counts(ticket.event)) }
}

module.exports = { checkinEvents, status, undo, validate, UNDO_WINDOW_MS }
