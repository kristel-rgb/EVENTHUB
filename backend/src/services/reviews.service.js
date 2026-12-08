const mongoose = require('mongoose')
const AppError = require('../utils/app-error')
const Event = require('../models/Event')
const Reservation = require('../models/Reservation')
const Review = require('../models/Review')
const User = require('../models/User')
const { verifyAccessToken } = require('../utils/auth-tokens')
const repository = require('../repositories/auth.repository')
const { shortName } = require('../utils/display')

const fail = (status, code, message, details = null) => new AppError(status, code, message, details)

/** Las reseñas se leen sin sesión; si viene un token válido, se sabe quién mira */
async function optionalUser(req) {
  // Igual que authenticate(): en las pruebas automáticas la sesión llega en encabezados de prueba
  if (process.env.NODE_ENV === 'test' && req.get('x-test-user-id')) return { _id: req.get('x-test-user-id') }
  const header = req.get('Authorization') || ''
  if (!header.startsWith('Bearer ')) return null
  try {
    const payload = verifyAccessToken(header.slice(7))
    if (payload.type !== 'access') return null
    const session = await repository.findSessionById(payload.sid)
    if (!session || session.revokedAt || session.expiresAt <= new Date()) return null
    const user = await User.findById(payload.sub).select('_id status').lean()
    return user && user.status === 'active' ? user : null
  } catch {
    return null
  }
}

/** ¿Puede calificar? Solo quien tuvo una reservación confirmada y después de la hora de inicio */
async function reviewBlock(userId, event) {
  if (!userId) return 'Ingresá para calificar este evento.'
  const attended = await Reservation.exists({ event: event._id, user: userId, status: 'confirmed' })
  if (!attended) return 'Solo pueden calificar las personas que tuvieron entrada para este evento.'
  if (!event.date || new Date(event.date) > new Date()) return 'Vas a poder calificarlo cuando el evento ocurra.'
  if (await Review.exists({ event: event._id, user: userId })) return 'Ya calificaste este evento. Podés editar tu reseña.'
  return null
}

function reviewView(review, author, viewerId) {
  return {
    _id: String(review._id),
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
    edited: new Date(review.updatedAt).getTime() !== new Date(review.createdAt).getTime(),
    author: { name: shortName(author) },
    mine: Boolean(viewerId) && String(review.user) === String(viewerId),
  }
}

async function summaryOf(eventId) {
  const rows = await Review.aggregate([
    { $match: { event: new mongoose.Types.ObjectId(String(eventId)), hidden: false } },
    { $group: { _id: '$rating', count: { $sum: 1 } } },
  ])
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  let count = 0
  let total = 0
  for (const row of rows) {
    distribution[row._id] = row.count
    count += row.count
    total += row._id * row.count
  }
  return { avg: count ? Math.round((total / count) * 10) / 10 : null, count, distribution }
}

async function findPublicEvent(id) {
  const event = mongoose.isObjectIdOrHexString(id) ? await Event.findById(id).select('date status').lean() : null
  if (!event || event.status === 'draft') throw fail(404, 'EVENT_NOT_FOUND', 'No se encontró el evento solicitado.')
  return event
}

async function list(eventId, { sort, page, limit }, viewer) {
  const event = await findPublicEvent(eventId)
  const viewerId = viewer ? viewer._id : null
  const filter = { event: event._id, hidden: false }
  if (viewerId) filter.user = { $ne: viewerId }
  const sortBy = { recent: { createdAt: -1 }, best: { rating: -1, createdAt: -1 }, worst: { rating: 1, createdAt: -1 } }[sort]

  const [items, total, mine, summary] = await Promise.all([
    Review.find(filter).sort(sortBy).skip((page - 1) * limit).limit(limit).lean(),
    Review.countDocuments(filter),
    viewerId ? Review.findOne({ event: event._id, user: viewerId }).lean() : null,
    summaryOf(event._id),
  ])
  const authors = await User.find({ _id: { $in: [...items.map(r => r.user), ...(mine ? [mine.user] : [])] } })
    .select('firstName lastName1 name').lean()
  const authorsById = new Map(authors.map(author => [String(author._id), author]))
  const block = await reviewBlock(viewerId, event)

  return {
    items: items.map(review => reviewView(review, authorsById.get(String(review.user)), viewerId)),
    page,
    limit,
    total,
    summary,
    myReview: mine
      ? { ...reviewView(mine, authorsById.get(String(mine.user)), viewerId), hidden: mine.hidden, hiddenReason: mine.hiddenReason || null }
      : null,
    canReview: !block,
    cannotReviewReason: mine ? null : block,
  }
}

async function create(eventId, input, user) {
  const event = await findPublicEvent(eventId)
  if (await Review.exists({ event: event._id, user: user._id })) {
    throw fail(409, 'REVIEW_EXISTS', 'Ya calificaste este evento. Podés editar tu reseña.')
  }
  const block = await reviewBlock(user._id, event)
  if (block) throw fail(403, 'REVIEW_NOT_ALLOWED', block)
  let review
  try {
    review = await Review.create({ event: event._id, user: user._id, rating: input.rating, comment: input.comment })
  } catch (error) {
    if (error.code === 11000) throw fail(409, 'REVIEW_EXISTS', 'Ya calificaste este evento. Podés editar tu reseña.')
    throw error
  }
  const author = await User.findById(user._id).select('firstName lastName1 name').lean()
  return { review: reviewView(review, author, user._id), summary: await summaryOf(event._id) }
}

async function findOwn(id, user) {
  const review = mongoose.isObjectIdOrHexString(id) ? await Review.findById(id) : null
  if (!review || String(review.user) !== String(user._id)) throw fail(404, 'REVIEW_NOT_FOUND', 'No encontramos esa reseña.')
  return review
}

async function update(id, input, user) {
  const review = await findOwn(id, user)
  if (review.hidden) throw fail(409, 'REVIEW_HIDDEN', 'Esta reseña fue ocultada por moderación y no se puede editar.')
  review.rating = input.rating
  review.comment = input.comment
  await review.save()
  const author = await User.findById(user._id).select('firstName lastName1 name').lean()
  return { review: reviewView(review, author, user._id), summary: await summaryOf(review.event) }
}

async function remove(id, user) {
  const review = await findOwn(id, user)
  await review.deleteOne()
  return { summary: await summaryOf(review.event) }
}

module.exports = { create, list, optionalUser, remove, summaryOf, update }
