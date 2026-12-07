const mongoose = require('mongoose')

const { Schema } = mongoose

const reviewSchema = new Schema({
  event: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  rating: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger },
  comment: { type: String, required: true, trim: true, minlength: 10, maxlength: 1000 },
  hidden: { type: Boolean, default: false, required: true },
  hiddenReason: {
    type: String,
    trim: true,
    default: null,
    minlength: 3,
    maxlength: 200,
    validate: {
      validator(value) { return value == null || value.length >= 3 },
      message: 'El motivo de moderación debe tener entre 3 y 200 caracteres.',
    },
  },
  hiddenAt: { type: Date, default: null },
  hiddenBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true })

reviewSchema.index({ event: 1, user: 1 }, { unique: true })
reviewSchema.index({ event: 1, hidden: 1, createdAt: -1 })
reviewSchema.index({ hidden: 1, hiddenAt: -1 })

module.exports = mongoose.models.Review || mongoose.model('Review', reviewSchema)
