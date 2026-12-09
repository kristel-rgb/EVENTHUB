const mongoose = require('mongoose')

const eventReminderSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  sentAt: { type: Date, default: null },
}, { timestamps: true })

module.exports = mongoose.models.EventReminder || mongoose.model('EventReminder', eventReminderSchema)
