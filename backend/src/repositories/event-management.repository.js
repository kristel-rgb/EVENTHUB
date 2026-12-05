const mongoose = require('mongoose')
const Category = require('../models/Category')
const Event = require('../models/Event')
const EventUpdate = require('../models/EventUpdate')
const Reservation = require('../models/Reservation')
const Ticket = require('../models/Ticket')
const AppError = require('../utils/app-error')

function eventNotFound() {
  return new AppError(404, 'EVENT_NOT_FOUND', 'No se encontró el evento solicitado.')
}

function eventNotCancellable() {
  return new AppError(409, 'EVENT_NOT_CANCELLABLE', 'Este evento no se puede cancelar.')
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function reservationSum(statuses, paymentStatus) {
  const conditions = [{ $in: ['$$reservation.status', statuses] }]
  if (paymentStatus) conditions.push({ $eq: ['$$reservation.paymentStatus', paymentStatus] })
  return {
    $reduce: {
      input: {
        $filter: {
          input: { $ifNull: ['$reservations', []] },
          as: 'reservation',
          cond: { $and: conditions },
        },
      },
      initialValue: 0,
      in: {
        $add: [
          '$$value',
          paymentStatus ? '$$this.total' : '$$this.quantity',
        ],
      },
    },
  }
}

async function listOrganizerEvents({ userId, isAdmin, status, q, sort, page, limit }) {
  const baseMatch = isAdmin ? {} : { organizer: new mongoose.Types.ObjectId(userId) }
  const filters = {}
  if (status) filters.displayStatus = status
  if (q) {
    const regex = new RegExp(escapeRegex(q), 'i')
    filters.$or = [
      { name: regex },
      { location: regex },
      { summary: regex },
      { 'category.name': regex },
    ]
  }
  const sortBy = {
    date: { date: 1, _id: 1 },
    recent: { createdAt: -1, _id: -1 },
    occupancy: { occupancy: -1, date: 1, _id: 1 },
    revenue: { revenue: -1, date: 1, _id: 1 },
  }[sort]
  const categoryStages = [
    { $lookup: { from: 'categories', localField: 'category', foreignField: '_id', as: 'category' } },
    { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
  ]
  const filterStages = Object.keys(filters).length ? [{ $match: filters }] : []

  const [result = {}] = await Event.aggregate([
    { $match: baseMatch },
    {
      $addFields: {
        displayStatus: {
          $cond: [
            { $and: [{ $eq: ['$status', 'published'] }, { $lte: ['$date', new Date()] }] },
            'finished',
            '$status',
          ],
        },
      },
    },
    {
      $facet: {
        counts: [
          { $group: { _id: '$displayStatus', count: { $sum: 1 } } },
        ],
        items: [
          ...categoryStages,
          ...filterStages,
          {
            $lookup: {
              from: 'reservations',
              localField: '_id',
              foreignField: 'event',
              as: 'reservations',
            },
          },
          {
            $addFields: {
              reserved: reservationSum(['confirmed', 'pending']),
              attendees: reservationSum(['confirmed']),
              revenue: reservationSum(['confirmed'], 'paid'),
              occupancy: {
                $cond: [
                  { $gt: ['$capacity', 0] },
                  { $divide: [{ $subtract: ['$capacity', '$availableSpots'] }, '$capacity'] },
                  0,
                ],
              },
            },
          },
          { $sort: sortBy },
          { $skip: (page - 1) * limit },
          { $limit: limit },
          { $project: { reservations: 0, occupancy: 0 } },
        ],
        total: [
          ...categoryStages,
          ...filterStages,
          { $count: 'count' },
        ],
      },
    },
  ])

  const counts = { all: 0, published: 0, draft: 0, finished: 0, cancelled: 0 }
  for (const row of result.counts || []) {
    if (Object.prototype.hasOwnProperty.call(counts, row._id)) counts[row._id] = row.count
    counts.all += row.count
  }
  return {
    items: result.items || [],
    page,
    limit,
    total: result.total && result.total[0] ? result.total[0].count : 0,
    counts,
  }
}

async function findCategoryById(id) {
  return Category.findById(id)
}

async function createEvent(values) {
  const event = await Event.create(values)
  return event.populate('category', '_id name slug')
}

async function findEventById(id) {
  return Event.findById(id)
}

async function saveEvent(event) {
  await event.save()
  return event.populate('category', '_id name slug')
}

async function createEventUpdate(values) {
  return EventUpdate.create(values)
}

async function deleteEvent(event) {
  return event.deleteOne()
}

async function findEventWithCategoryById(id) {
  return Event.findById(id).populate('category', '_id name slug')
}

async function cancelPublishedEvent(id, userId, isAdmin) {
  const session = await mongoose.startSession()
  let outcome

  try {
    await session.withTransaction(async () => {
      const ownerFilter = isAdmin ? {} : { organizer: userId }
      const event = await Event.findOne({ _id: id, ...ownerFilter }).session(session)
      if (!event) throw eventNotFound()
      if (event.status !== 'published' || !event.date || event.date <= new Date()) {
        throw eventNotCancellable()
      }

      const now = new Date()
      const reservations = await Reservation.find({
        event: event._id,
        status: { $in: ['pending', 'confirmed'] },
      }).select('_id quantity ticketType').session(session).lean()
      const reservationIds = reservations.map(reservation => reservation._id)
      const quantitiesByType = new Map()
      let totalQuantity = 0

      for (const reservation of reservations) {
        const typeId = String(reservation.ticketType)
        quantitiesByType.set(typeId, (quantitiesByType.get(typeId) || 0) + reservation.quantity)
        totalQuantity += reservation.quantity
      }

      if (reservationIds.length) {
        const result = await Reservation.updateMany(
          { _id: { $in: reservationIds }, status: { $in: ['pending', 'confirmed'] } },
          { $set: { status: 'cancelled', cancelledAt: now, cancelledBy: 'organizer' } },
          { session },
        )
        if (result.modifiedCount !== reservationIds.length) throw eventNotCancellable()

        await Ticket.updateMany(
          { reservation: { $in: reservationIds }, status: { $ne: 'cancelled' } },
          { $set: { status: 'cancelled', usedAt: null, validatedBy: null, gate: null } },
          { session },
        )
      }

      for (const [typeId, quantity] of quantitiesByType) {
        const ticketType = event.ticketTypes.id(typeId)
        if (!ticketType || ticketType.available + quantity > ticketType.capacity) {
          throw eventNotCancellable()
        }
        ticketType.available += quantity
      }
      event.availableSpots += totalQuantity
      event.status = 'cancelled'
      await event.save({ session })
      await EventUpdate.create([{
        event: event._id,
        kind: 'cancelled',
        fields: [],
        message: 'El evento fue cancelado por el organizador.',
      }], { session })

      outcome = { eventId: event._id, reservationIds }
    })
  } finally {
    await session.endSession()
  }

  return outcome
}

module.exports = {
  cancelPublishedEvent,
  createEvent,
  createEventUpdate,
  deleteEvent,
  findCategoryById,
  findEventById,
  findEventWithCategoryById,
  listOrganizerEvents,
  saveEvent,
}
