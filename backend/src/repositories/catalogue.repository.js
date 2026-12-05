const Category = require('../models/Category')
const Event = require('../models/Event')
const Review = require('../models/Review')
const normalizeSearchText = require('../utils/normalize-search-text')

const eventProjection = [
  'name', 'description', 'category', 'imageUrl', 'location', 'date', 'ticketTypes',
  'capacity', 'availableSpots', 'price', 'status', 'organizer', 'summary', 'imageAlt',
  'venueName', 'address', 'city', 'province', 'endDate', 'doorsOpenMinutes',
  'maxPerPurchase', 'minAge', 'accessibility', 'importantInfo', 'cancellationPolicy',
  'contactEmail', 'contactPhone', 'createdAt', 'updatedAt',
].join(' ')

function tokensFor(value) {
  return normalizeSearchText(value).split(/\s+/).filter(Boolean)
}

async function listCategories() {
  return Category.find({}, '_id name slug').sort({ order: 1, name: 1 }).lean()
}

async function listLocations(now) {
  return Event.aggregate([
    { $match: { status: 'published', date: { $gt: now } } },
    { $group: { _id: '$location', count: { $sum: 1 } } },
    { $project: { _id: 0, name: '$_id', count: 1 } },
    { $sort: { count: -1, name: 1 } },
  ])
}

async function resolveCategoryIds(query) {
  const category = await Category.findOne({ slug: query.category }, '_id').lean()
  return category ? [category._id] : []
}

async function findPublicEvents(query, now, { includeTextSearch = true } = {}) {
  const filter = { status: 'published', date: { $gt: now } }
  if (query.from) filter.date.$gte = query.from
  if (query.to) filter.date.$lte = query.to
  if (query.location) filter.location = query.location

  if (query.price === 'free') filter.price = 0
  if (query.price === 'paid') filter.price = { $gt: 0 }

  if (query.category) {
    const categoryIds = await resolveCategoryIds(query)
    if (!categoryIds.length) return []
    filter.category = categoryIds[0]
  }

  if (query.q && includeTextSearch) {
    const tokens = tokensFor(query.q)
    const categories = await Category.find({}, '_id name').lean()
    const matchingCategoryIds = categories
      .filter(category => tokens.some(token => normalizeSearchText(category.name).includes(token)))
      .map(category => category._id)
    filter.$or = [{ $text: { $search: query.q } }]
    if (matchingCategoryIds.length) {
      filter.$or.push({ category: { $in: matchingCategoryIds } })
    }
  }

  return Event.find(filter, eventProjection)
    .populate('category', '_id name slug')
    .populate('organizer', '_id name')
    .lean()
}

async function findPublicEventById(id, { includeDraft = false } = {}) {
  const filter = { _id: id }
  if (!includeDraft) filter.status = { $in: ['published', 'cancelled', 'finished'] }
  return Event.findOne(filter, eventProjection)
    .populate('category', '_id name slug')
    .populate('organizer', '_id name')
    .lean()
}

async function getVisibleRatings(eventIds) {
  if (!eventIds.length) return new Map()
  const rows = await Review.aggregate([
    { $match: { event: { $in: eventIds }, hidden: false } },
    { $group: { _id: '$event', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ])
  return new Map(rows.map(row => [
    String(row._id),
    { ratingAvg: Math.round(row.avg * 10) / 10, ratingCount: row.count },
  ]))
}

module.exports = {
  findPublicEventById,
  findPublicEvents,
  getVisibleRatings,
  listCategories,
  listLocations,
}
