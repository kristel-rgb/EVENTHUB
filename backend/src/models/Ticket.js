const mongoose = require('mongoose')

const { Schema } = mongoose

const ticketSchema = new Schema({
  code: { type: String, required: true, trim: true },
  reservation: { type: Schema.Types.ObjectId, ref: 'Reservation', required: true },
  event: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['active', 'used', 'cancelled'], default: 'active', required: true },
  usedAt: { type: Date, default: null },
  validatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  gate: { type: String, trim: true, maxlength: 40, default: null },
  qrValue: { type: String, required: true, select: false },
}, { timestamps: true })

ticketSchema.index({ code: 1 }, { unique: true })
ticketSchema.index({ user: 1 })
ticketSchema.index({ event: 1, status: 1 })
ticketSchema.index({ event: 1, usedAt: -1 })
ticketSchema.index({ reservation: 1 })

module.exports = mongoose.models.Ticket || mongoose.model('Ticket', ticketSchema)
