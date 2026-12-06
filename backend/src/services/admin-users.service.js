const User = require('../models/User')
const Event = require('../models/Event')
const Reservation = require('../models/Reservation')
const AppError = require('../utils/app-error')

const {
  getAccountKind,
} = require('./admin-permissions.service')

const {
  getAccountStatus,
  serializeAccountRow,
  serializeAccountDetail,
} = require('../utils/admin-user-serializer')

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

async function listUsers(query) {
  const page = Math.max(1, Number(query.page) || 1)
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 20))
  const search = normalizeText(query.q)

  const users = await User.find()
    .select('+passwordHash +googleId')
    .sort({ createdAt: -1 })

  const counts = {
    all: users.length,
    attendee: 0,
    organization: 0,
    venue: 0,
    admin: 0,
  }

  for (const user of users) {
    counts[getAccountKind(user)]++
  }

  const filtered = users.filter(user => {
    const kind = getAccountKind(user)
    const status = getAccountStatus(user)

    const text = normalizeText([
      user.name,
      user.username,
      user.email,
      user.organizationName,
    ].join(' '))

    return (
      (!search || text.includes(search)) &&
      (!query.kind || kind === query.kind) &&
      (!query.status || status === query.status)
    )
  })

  const start = (page - 1) * limit

  return {
    items: filtered
      .slice(start, start + limit)
      .map(serializeAccountRow),
    page,
    limit,
    total: filtered.length,
    counts,
  }
}

async function getUser(id) {
  const user = await User.findById(id)
    .select('+passwordHash +googleId')

  if (!user) {
    throw new AppError(
      404,
      'USER_NOT_FOUND',
      'No se encontró el usuario.'
    )
  }

  const events = await Event.countDocuments({
    organizer: user._id,
  })

  const publishedEvents = await Event.countDocuments({
    organizer: user._id,
    status: 'published',
  })

  const reservations = await Reservation.countDocuments({
    user: user._id,
  })

  return serializeAccountDetail(user, {
    events,
    publishedEvents,
    reservations,
  })
}

module.exports = {
  listUsers,
  getUser,
}