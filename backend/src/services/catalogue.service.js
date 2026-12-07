const AppError = require('../utils/app-error')
const repository = require('../repositories/catalogue.repository')
const normalizeSearchText = require('../utils/normalize-search-text')

function matchesAllWords(event, query) {
  const searchableText = normalizeSearchText([
    event.name,
    event.location,
    event.category ? event.category.name : '',
  ].join(' '))
  return normalizeSearchText(query).split(/\s+/).filter(Boolean).every(word => searchableText.includes(word))
}

function phoneticKey(value) {
  return normalizeSearchText(value)
    .replace(/[zcs]/g, 's')
    .replace(/[bv]/g, 'b')
    .replace(/[gj]/g, 'g')
    .replace(/[iy]/g, 'i')
}

function editDistance(left, right) {
  const row = Array.from({ length: right.length + 1 }, (_, index) => index)
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    let previous = row[0]
    row[0] = leftIndex
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      const old = row[rightIndex]
      row[rightIndex] = Math.min(
        row[rightIndex] + 1,
        row[rightIndex - 1] + 1,
        previous + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1),
      )
      previous = old
    }
  }
  return row[right.length]
}

function suggestQuery(query, events) {
  const vocabulary = new Map()
  for (const event of events) {
    const words = [event.name, event.location, event.category ? event.category.name : '']
      .join(' ')
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean)
    for (const word of words) {
      const normalized = normalizeSearchText(word)
      if (normalized.length > 1 && !vocabulary.has(normalized)) vocabulary.set(normalized, normalized)
    }
  }

  let changed = false
  const corrected = normalizeSearchText(query).split(/\s+/).filter(Boolean).map(word => {
    if (vocabulary.has(word)) return word
    const key = phoneticKey(word)
    const threshold = word.length <= 3 ? 1 : word.length <= 8 ? 2 : 3
    let bestWord = null
    let bestDistance = threshold + 1
    for (const candidate of vocabulary.values()) {
      const distance = editDistance(key, phoneticKey(candidate))
      if (distance < bestDistance || (distance === bestDistance && candidate < bestWord)) {
        bestWord = candidate
        bestDistance = distance
      }
    }
    if (bestWord && bestDistance <= threshold) {
      changed = true
      return bestWord
    }
    return word
  })

  return changed ? corrected.join(' ') : null
}

function compareEvents(sort) {
  return (left, right) => {
    if (sort === 'price_asc' && left.price !== right.price) return left.price - right.price
    if (sort === 'price_desc' && left.price !== right.price) return right.price - left.price
    if (sort === 'popular') {
      const leftSold = (left.capacity - left.availableSpots) / left.capacity
      const rightSold = (right.capacity - right.availableSpots) / right.capacity
      if (leftSold !== rightSold) return rightSold - leftSold
    }
    const dateDifference = new Date(left.date) - new Date(right.date)
    if (dateDifference) return dateDifference
    return String(left._id).localeCompare(String(right._id))
  }
}

function applyRatings(events, ratings) {
  return events.map(event => ({
    ...event,
    ratingAvg: ratings.has(String(event._id)) ? ratings.get(String(event._id)).ratingAvg : null,
    ratingCount: ratings.has(String(event._id)) ? ratings.get(String(event._id)).ratingCount : 0,
  }))
}

async function listCategories() {
  return repository.listCategories()
}

async function listLocations() {
  return repository.listLocations(new Date())
}

async function listEvents(query) {
  const now = new Date()
  let events = await repository.findPublicEvents(query, now)
  if (query.q) events = events.filter(event => matchesAllWords(event, query.q))

  let didYouMean = null
  if (query.q && events.length === 0) {
    const vocabularyEvents = await repository.findPublicEvents({ ...query, q: undefined }, now, {
      includeTextSearch: false,
    })
    const suggestion = suggestQuery(query.q, vocabularyEvents)
    if (suggestion) {
      const suggestedQuery = { ...query, q: suggestion }
      const suggestedEvents = (await repository.findPublicEvents(suggestedQuery, now))
        .filter(event => matchesAllWords(event, suggestion))
      if (suggestedEvents.length) {
        events = suggestedEvents
        didYouMean = suggestion
      }
    }
  }

  events.sort(compareEvents(query.sort))
  const total = events.length
  const start = (query.page - 1) * query.limit
  const pageEvents = events.slice(start, start + query.limit)
  const ratings = await repository.getVisibleRatings(pageEvents.map(event => event._id))

  return {
    items: applyRatings(pageEvents, ratings),
    page: query.page,
    limit: query.limit,
    total,
    didYouMean,
  }
}

async function getEvent(id, { preview = false, user } = {}) {
  const event = await repository.findPublicEventById(id, { includeDraft: preview })
  const ownsEvent = event && event.organizer && user
    && String(event.organizer._id) === String(user._id)
  const canPreview = user && (user.role === 'admin' || ownsEvent)
  if (!event || (preview && !canPreview)) {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'No se encontró el evento solicitado.')
  }
  const ratings = await repository.getVisibleRatings([event._id])
  return applyRatings([event], ratings)[0]
}

module.exports = { getEvent, listCategories, listEvents, listLocations }
