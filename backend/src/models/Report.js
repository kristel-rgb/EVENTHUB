const mongoose = require('mongoose')

const { Schema } = mongoose

const reportSchema = new Schema({
  owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: ['organizer-summary', 'event-reservations'], required: true },
  format: { type: String, enum: ['csv', 'pdf'], required: true },
  event: {
    type: Schema.Types.ObjectId,
    ref: 'Event',
    default: null,
    validate: {
      validator(value) {
        return this.type === 'event-reservations' ? value != null : value == null
      },
      message: 'El evento solo se usa en reportes de reservaciones y es obligatorio para estos.',
    },
  },
  period: {
    type: Number,
    enum: [7, 30, 90, null],
    default: null,
    validate: {
      validator(value) {
        return this.type === 'organizer-summary' ? value != null : value == null
      },
      message: 'El período solo se usa en resúmenes de organizador y es obligatorio para estos.',
    },
  },
  title: { type: String, required: true, trim: true, minlength: 1 },
  status: { type: String, enum: ['processing', 'ready', 'failed'], default: 'processing', required: true },
  s3Key: {
    type: String,
    default: null,
    trim: true,
    required() { return this.status === 'ready' },
  },
  error: {
    type: String,
    default: null,
    trim: true,
    required() { return this.status === 'failed' },
  },
}, { timestamps: true })

reportSchema.index({ owner: 1, createdAt: -1 })

module.exports = mongoose.models.Report || mongoose.model('Report', reportSchema)
