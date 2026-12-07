const User = require('../models/User')
const Event = require('../models/Event')

const {
  getAccountKind,
} = require('./admin-permissions.service')

const {
  getAccountStatus,
} = require('../utils/admin-user-serializer')

async function listOrganizers() {
  const organizers = await User.find({
    role: 'organizer',
  })
    .select('+passwordHash +googleId')
    .collation({ locale: 'es', strength: 1 })
    .sort({ name: 1 })

  return Promise.all(
    organizers.map(async organizer => {
      const events = await Event.countDocuments({
        organizer: organizer._id,
      })

      return {
        _id: String(organizer._id),
        name: organizer.name,
        kind: getAccountKind(organizer),
        events,
        status: getAccountStatus(organizer),
      }
    })
  )
}

module.exports = {
  listOrganizers,
}