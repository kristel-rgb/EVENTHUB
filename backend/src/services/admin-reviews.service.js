const Review = require('../models/Review')
const Event = require('../models/Event')
const AuditLog = require('../models/AuditLog')
const AppError = require('../utils/app-error')
const { isFlagged } = require('../config/moderation')

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

async function listReviews(query) {
  const page = Number(query.page) || 1
  const limit = Number(query.limit) || 20
  const status = query.status || 'flagged'
  const search = normalizeText(query.q)

  const reviews = await Review.find()
    .populate('event', 'name')
    .populate('user', 'name username')
    .populate('hiddenBy', 'name')

  const counts = {
    flagged: 0,
    visible: 0,
    hidden: 0,
  }

  const items = reviews.map(review => {
    const flagged = !review.hidden && isFlagged(review.comment)

    if (review.hidden) {
      counts.hidden++
    } else {
      counts.visible++

      if (flagged) counts.flagged++
    }

    return {
      _id: String(review._id),
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
      updatedAt: review.updatedAt,
      hidden: review.hidden,
      hiddenReason: review.hiddenReason,
      hiddenAt: review.hiddenAt,
      hiddenBy: review.hiddenBy?.name || null,
      flagged,
      event: review.event,
      author: review.user,
    }
  })

  const filtered = items.filter(item => {
    const text = normalizeText([
      item.comment,
      item.event?.name,
      item.author?.name,
      item.author?.username,
    ].join(' '))

    const matchesStatus =
      (status === 'flagged' && item.flagged) ||
      (status === 'visible' && !item.hidden) ||
      (status === 'hidden' && item.hidden)

    return matchesStatus && text.includes(search)
  })

  filtered.sort((a, b) => {
    return new Date(b.hiddenAt || b.createdAt) -
      new Date(a.hiddenAt || a.createdAt)
  })

  const start = (page - 1) * limit

  return {
    items: filtered.slice(start, start + limit),
    page,
    limit,
    total: filtered.length,
    counts,
  }
}

async function updateReview(id, data, actorId) {
  const review = await Review.findById(id)

  if (!review) {
    throw new AppError(
      404,
      'REVIEW_NOT_FOUND',
      'No se encontró la reseña.'
    )
  }

  review.hidden = data.hidden
  review.hiddenReason = data.hidden ? data.reason : null
  review.hiddenAt = data.hidden ? new Date() : null
  review.hiddenBy = data.hidden ? actorId : null

  await review.save()

  const visibleReviews = await Review.find({
    event: review.event,
    hidden: false,
  })

  const ratingCount = visibleReviews.length

  const ratingAvg = ratingCount
    ? visibleReviews.reduce((sum, item) => sum + item.rating, 0) / ratingCount
    : 0

  await Event.updateOne(
    { _id: review.event },
    { $set: { ratingAvg, ratingCount } }
  )

  await AuditLog.create({
    actor: actorId,
    action: data.hidden ? 'HIDE_REVIEW' : 'RESTORE_REVIEW',
    resource: 'Review',
    resourceId: review._id,
    changes: {
      hidden: review.hidden,
      reason: review.hiddenReason,
    },
  })

  return {
    _id: String(review._id),
    hidden: review.hidden,
    hiddenReason: review.hiddenReason,
  }
}

module.exports = {
  listReviews,
  updateReview,
}