const mongoose = require('mongoose')

const { Schema } = mongoose

const reservationSchema = new Schema({
  event: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  quantity: { type: Number, required: true, min: 1, max: 10, validate: Number.isInteger },
  ticketType: { type: Schema.Types.ObjectId, required: true },
  ticketTypeName: { type: String, required: true, trim: true },
  unitPrice: { type: Number, required: true, min: 0, validate: Number.isInteger },
  total: {
    type: Number,
    required: true,
    min: 0,
    validate: {
      validator(value) { return value === this.unitPrice * this.quantity },
      message: 'El total debe coincidir con el precio unitario por la cantidad.',
    },
  },
  status: { type: String, enum: ['pending', 'confirmed', 'cancelled'], default: 'pending', required: true },
  paymentStatus: { type: String, enum: ['pending', 'paid', 'free'], default: 'pending', required: true },
  paymentRef: { type: String, default: null, trim: true },
  paidAt: { type: Date, default: null },
  expiresAt: { type: Date, default: null },
  cancelledAt: { type: Date, default: null },
  cancelledBy: { type: String, enum: ['customer', 'organizer', 'system', null], default: null },
  ticketsSentAt: { type: Date, default: null },
}, { timestamps: true })

reservationSchema.index({ event: 1, status: 1, createdAt: -1 })
reservationSchema.index({ user: 1, status: 1, createdAt: -1 })
reservationSchema.index({ status: 1, expiresAt: 1 })
reservationSchema.index({ createdAt: 1 })

module.exports = mongoose.models.Reservation || mongoose.model('Reservation', reservationSchema)
