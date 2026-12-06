const mongoose = require('mongoose')

const { Schema } = mongoose

const emailTokenSchema = new Schema({
  user: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  type: {
    type: String,
    enum: ['verify', 'reset', 'invite'],
    required: true,
  },
  tokenHash: {
    type: String,
    required: true,
    unique: true,
    select: false,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
  usedAt: {
    type: Date,
    default: null,
  },
}, { timestamps: true })

emailTokenSchema.index({ user: 1, type: 1 })
emailTokenSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
)

module.exports = mongoose.models.EmailToken ||
  mongoose.model('EmailToken', emailTokenSchema)