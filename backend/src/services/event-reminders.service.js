const Event = require('../models/Event')
const EventReminder = require('../models/EventReminder')
const Reservation = require('../models/Reservation')
const User = require('../models/User')
const { sendReminder } = require('./notifications.service')

const reminderWindowMs = 24 * 60 * 60 * 1000

async function sendUpcomingEventReminders(now) {
  let sent = 0
  let failed = 0
  const events = Event.find({
    status: 'published',
    date: { $gt: now, $lte: new Date(now.getTime() + reminderWindowMs) },
  }).select('name date location').lean().cursor()

  for await (const event of events) {
    const userIds = await Reservation.distinct('user', {
      event: event._id,
      status: 'confirmed',
      paymentStatus: { $in: ['paid', 'free'] },
    })
    const users = User.find({
      _id: { $in: userIds },
      status: 'active',
    }).select('name email').lean().cursor()

    for await (const user of users) {
      if (event.date <= new Date()) break

      // MongoDB's unique _id lets only one invocation claim this recipient.
      const reminderId = `${event._id}:${user._id}`
      try {
        await EventReminder.create({ _id: reminderId })
      } catch (error) {
        if (error.code === 11000) continue
        throw error
      }

      if (await sendReminder(user, event)) {
        await EventReminder.updateOne({ _id: reminderId }, { $set: { sentAt: new Date() } })
        sent++
      } else {
        await EventReminder.deleteOne({ _id: reminderId })
        failed++
      }
    }
  }

  return { sent, failed }
}

module.exports = { sendUpcomingEventReminders }
