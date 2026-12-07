const mongoose = require('mongoose')
const Event = require('../models/Event')
const Reservation = require('../models/Reservation')
const Ticket = require('../models/Ticket')
const User = require('../models/User')
const { createQrValue, createTicketCode } = require('../utils/ticket-qr')

const { ObjectId } = mongoose.Types

/**
 * Compra sin sobreventa (RF-05):
 * 1. Descuenta los espacios con UNA operación atómica que solo se aplica si todavía alcanzan
 *    ($elemMatch con available >= quantity). Si dos personas compran el último espacio a la vez,
 *    MongoDB aplica una sola actualización y la otra recibe null.
 * 2. En la misma transacción crea la reservación y una entrada (Ticket) por cada espacio.
 * Devuelve null si no había espacios suficientes.
 */
async function purchase({ eventId, ticketTypeId, quantity, user, unitPrice, ticketTypeName, now }) {
  const session = await mongoose.startSession()
  let outcome = null
  try {
    await session.withTransaction(async () => {
      outcome = null
      const event = await Event.findOneAndUpdate(
        {
          _id: eventId,
          status: 'published',
          date: { $gt: now },
          ticketTypes: { $elemMatch: { _id: ticketTypeId, available: { $gte: quantity } } },
        },
        { $inc: { 'ticketTypes.$.available': -quantity, availableSpots: -quantity } },
        { new: true, session },
      )
      if (!event) return

      const free = unitPrice === 0
      const [reservation] = await Reservation.create([{
        event: event._id,
        user: user._id,
        quantity,
        ticketType: ticketTypeId,
        ticketTypeName,
        unitPrice,
        total: unitPrice * quantity,
        // Sin pasarela de pago (el enunciado no la exige): la compra se confirma al instante.
        status: 'confirmed',
        paymentStatus: free ? 'free' : 'paid',
        paidAt: free ? null : now,
        ticketsSentAt: now,
      }], { session })

      const tickets = Array.from({ length: quantity }, () => {
        const _id = new ObjectId()
        return {
          _id,
          code: createTicketCode(),
          reservation: reservation._id,
          event: event._id,
          user: user._id,
          status: 'active',
          qrValue: createQrValue(_id),
        }
      })
      await Ticket.insertMany(tickets, { session })
      outcome = { event, reservation, tickets }
    })
  } finally {
    await session.endSession()
  }
  return outcome
}

/** Cancela una reservación y devuelve sus espacios al tipo de entrada, en una transacción */
async function cancel(reservationId, by, now) {
  const session = await mongoose.startSession()
  let cancelled = null
  try {
    await session.withTransaction(async () => {
      cancelled = null
      const reservation = await Reservation.findOneAndUpdate(
        { _id: reservationId, status: { $in: ['pending', 'confirmed'] } },
        { $set: { status: 'cancelled', cancelledAt: now, cancelledBy: by } },
        { new: true, session },
      )
      if (!reservation) return
      await Ticket.updateMany(
        { reservation: reservation._id, status: 'active' },
        { $set: { status: 'cancelled' } },
        { session },
      )
      await Event.updateOne(
        { _id: reservation.event, 'ticketTypes._id': reservation.ticketType },
        { $inc: { 'ticketTypes.$.available': reservation.quantity, availableSpots: reservation.quantity } },
        { session },
      )
      cancelled = reservation
    })
  } finally {
    await session.endSession()
  }
  return cancelled
}

function findReservationById(id) {
  return Reservation.findById(id).lean()
}

function findEventsByIds(ids) {
  return Event.find({ _id: { $in: ids } })
    .select('name date location status cancellationPolicy organizer price capacity imageUrl category')
    .populate('category', '_id name slug')
    .lean()
}

function findUsersByIds(ids) {
  return User.find({ _id: { $in: ids } }).select('name firstName lastName1 email phone').lean()
}

/** Cuántas entradas usadas tiene cada reservación */
async function usedTicketsByReservation(reservationIds) {
  const rows = await Ticket.aggregate([
    { $match: { reservation: { $in: reservationIds.map(id => new ObjectId(String(id))) }, status: 'used' } },
    { $group: { _id: '$reservation', count: { $sum: 1 } } },
  ])
  return new Map(rows.map(row => [String(row._id), row.count]))
}

function findTicketsOfUser(userId) {
  return Ticket.find({ user: userId }).select('+qrValue').lean()
}

function findTicketsOfReservation(reservationId) {
  return Ticket.find({ reservation: reservationId }).select('code status usedAt').sort({ code: 1 }).lean()
}

function findReservationsOfUser(userId, status) {
  const filter = { user: userId }
  if (status) filter.status = status
  return Reservation.find(filter).sort({ createdAt: -1 }).lean()
}

function markTicketsSent(reservationId, now) {
  return Reservation.updateOne({ _id: reservationId }, { $set: { ticketsSentAt: now } })
}

function findEventIdsOfOrganizer(scope) {
  const filter = scope ? { organizer: scope } : {}
  return Event.find(filter).select('_id name price capacity').lean()
}

/** Ids de reservaciones que tienen una entrada con ese código */
async function reservationIdsByTicketCode(code) {
  const tickets = await Ticket.find({ code }).select('reservation').lean()
  return tickets.map(ticket => ticket.reservation)
}

/** Lista del organizador: búsqueda, conteos por estado, página y total en una sola consulta */
async function listForOrganizer({ eventIds, status, search, sort, page, limit }) {
  const sortBy = {
    recent: { createdAt: -1, _id: -1 },
    oldest: { createdAt: 1, _id: 1 },
    total: { total: -1, createdAt: -1 },
    quantity: { quantity: -1, createdAt: -1 },
  }[sort]

  const pipeline = [
    { $match: { event: { $in: eventIds } } },
    {
      $lookup: {
        from: 'users',
        localField: 'user',
        foreignField: '_id',
        pipeline: [{ $project: { name: 1, email: 1 } }],
        as: 'customer',
      },
    },
    { $unwind: '$customer' },
    { $addFields: { code: { $concat: ['R-', { $toUpper: { $substrCP: [{ $toString: '$_id' }, 20, 4] } }] } } },
  ]
  if (search) {
    const or = [{ 'customer.name': search.regex }, { 'customer.email': search.regex }, { code: search.regex }]
    if (search.reservationIds.length) or.push({ _id: { $in: search.reservationIds } })
    pipeline.push({ $match: { $or: or } })
  }
  pipeline.push({
    $facet: {
      counts: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
      items: [
        ...(status ? [{ $match: { status } }] : []),
        { $sort: sortBy },
        { $skip: (page - 1) * limit },
        { $limit: limit },
      ],
      total: [...(status ? [{ $match: { status } }] : []), { $count: 'count' }],
    },
  })
  const [result = {}] = await Reservation.aggregate(pipeline)
  return result
}

/** Resumen del alcance elegido (sin la búsqueda) */
async function summaryForOrganizer(eventIds, weekAgo) {
  const [row = {}] = await Reservation.aggregate([
    { $match: { event: { $in: eventIds } } },
    {
      $group: {
        _id: null,
        reservations: { $sum: { $cond: [{ $eq: ['$status', 'confirmed'] }, 1, 0] } },
        newThisWeek: {
          $sum: { $cond: [{ $and: [{ $eq: ['$status', 'confirmed'] }, { $gte: ['$createdAt', weekAgo] }] }, 1, 0] },
        },
        ticketsSold: { $sum: { $cond: [{ $eq: ['$status', 'confirmed'] }, '$quantity', 0] } },
        ticketsPending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, '$quantity', 0] } },
        revenue: { $sum: { $cond: [{ $eq: ['$status', 'confirmed'] }, '$total', 0] } },
      },
    },
  ])
  const checkedIn = await Ticket.countDocuments({ event: { $in: eventIds }, status: 'used' })
  return { ...row, checkedIn }
}

module.exports = {
  cancel,
  findEventIdsOfOrganizer,
  findEventsByIds,
  findReservationById,
  findReservationsOfUser,
  findTicketsOfReservation,
  findTicketsOfUser,
  findUsersByIds,
  listForOrganizer,
  markTicketsSent,
  purchase,
  reservationIdsByTicketCode,
  summaryForOrganizer,
  usedTicketsByReservation,
}
