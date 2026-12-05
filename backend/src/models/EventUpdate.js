const mongoose = require('mongoose')

const { Schema } = mongoose

const eventUpdateSchema = new Schema({
  event: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
  kind: { type: String, enum: ['changed', 'cancelled'], required: true },
  fields: {
    type: [{ type: String, enum: ['date', 'venue'] }],
    required: true,
    validate: {
      validator(fields) { return this.kind !== 'cancelled' || fields.length === 0 },
      message: 'Una cancelación no debe enumerar campos modificados.',
    },
  },
  message: { type: String, required: true, trim: true, minlength: 1 },
  createdAt: { type: Date, default: Date.now, required: true },
}, { versionKey: false })

eventUpdateSchema.index({ event: 1, createdAt: -1 })

module.exports = mongoose.models.EventUpdate || mongoose.model('EventUpdate', eventUpdateSchema)
