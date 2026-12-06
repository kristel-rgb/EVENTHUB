const User = require('../models/User')
const Event = require('../models/Event')
const Category = require('../models/Category')
const Review = require('../models/Review')
const Ticket = require('../models/Ticket')

const { getSales } = require('./admin-sales.service')
const { getAccountKind } = require('./admin-permissions.service')
const { isFlagged } = require('../config/moderation')

async function getStats(period = 30) {
  const now = new Date()
  const dayMs = 24 * 60 * 60 * 1000

  const start = new Date(now.getTime() - period * dayMs)
  const previousStart = new Date(start.getTime() - period * dayMs)

  const current = await getSales(start, now, period)
  const previous = await getSales(previousStart, start, period)

  const users = await User.find().sort({ createdAt: -1 })
  const events = await Event.find()
  const categories = await Category.find()
  const reviews = await Review.find()

  const accounts = {
    attendee: 0,
    organization: 0,
    venue: 0,
    admin: 0,
  }

  for (const user of users) {
    accounts[getAccountKind(user)]++
  }

  const eventCounts = {
    published: 0,
    draft: 0,
    finished: 0,
    cancelled: 0,
  }

  for (const event of events) {
    if (event.status === 'published' && event.date <= now) {
      eventCounts.finished++
    } else {
      eventCounts[event.status]++
    }
  }

  const activeEvents = events.filter(event =>
    event.status === 'published' && event.date > now
  )

  const capacity = activeEvents.reduce(
    (sum, event) => sum + event.capacity, 0
  )

  const sold = activeEvents.reduce(
    (sum, event) => sum + event.capacity - event.availableSpots, 0
  )

  const checkedIn = await Ticket.countDocuments({
    status: 'used',
    usedAt: { $gte: start, $lt: now },
  })

  const categoryStats = categories.map(category => ({
    _id: String(category._id),
    name: category.name,
    events: activeEvents.filter(event =>
      String(event.category) === String(category._id)
    ).length,
  }))

  const eventSales = events.map(event => {
    const reservations = current.reservations.filter(item =>
      String(item.event) === String(event._id)
    )

    return {
      _id: String(event._id),
      name: event.name,
      date: event.date,
      organizer: String(event.organizer),
      tickets: reservations.reduce(
        (sum, item) => sum + item.quantity, 0
      ),
      revenue: reservations.reduce(
        (sum, item) => sum + item.total, 0
      ),
    }
  })

  const topEvents = eventSales
    .filter(event => event.tickets > 0)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5)
    .map(({ organizer, ...event }) => event)

  const topOrganizations = users
    .filter(user => user.role === 'organizer')
    .map(user => {
      const ownedEvents = eventSales.filter(event =>
        event.organizer === String(user._id)
      )

      return {
        _id: String(user._id),
        name: user.name,
        kind: getAccountKind(user),
        events: ownedEvents.length,
        tickets: ownedEvents.reduce(
          (sum, event) => sum + event.tickets, 0
        ),
        revenue: ownedEvents.reduce(
          (sum, event) => sum + event.revenue, 0
        ),
      }
    })
    .filter(user => user.tickets > 0)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5)

  return {
    period,
    kpis: {
      users: {
        value: users.length,
        new: users.filter(user =>
          user.createdAt >= start && user.createdAt < now
        ).length,
        newPrevious: users.filter(user =>
          user.createdAt >= previousStart && user.createdAt < start
        ).length,
      },
      tickets: {
        value: current.tickets,
        previous: previous.tickets,
        series: current.series.map(item => item.tickets),
      },
      revenue: {
        value: current.revenue,
        previous: previous.revenue,
        series: current.series.map(item => item.revenue),
      },
      occupancy: {
        value: capacity ? Math.round(sold / capacity * 100) : 0,
        activeEvents: activeEvents.length,
      },
      checkedIn,
    },
    sales: {
      current: current.series,
      previous: previous.series,
    },
    accounts,
    events: eventCounts,
    categories: categoryStats,
    topEvents,
    topOrganizations,
    recentAccounts: users.slice(0, 5).map(user => ({
      _id: String(user._id),
      name: user.name,
      kind: getAccountKind(user),
      createdAt: user.createdAt,
    })),
    moderation: {
      flagged: reviews.filter(review =>
        !review.hidden && isFlagged(review.comment)
      ).length,
      hidden: reviews.filter(review => review.hidden).length,
      total: reviews.length,
    },
  }
}

module.exports = {
  getStats,
}