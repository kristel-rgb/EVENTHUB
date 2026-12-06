const mongoose = require('mongoose')

const { Schema } = mongoose

const sessionSchema = new Schema({
  user: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  refreshTokenHash: {
    type: String,
    required: true,
    select: false,
    unique: true,
  },
  familyId: {
    type: String,
    required: true,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
  revokedAt: {
    type: Date,
    default: null,
  },
  reuseDetectedAt: {
        type: Date,
        default: null,
  },
  replacedBy: {
    type: Schema.Types.ObjectId,
    ref: 'Session',
    default: null,
  },
}, { timestamps: true })

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })
sessionSchema.index({ user: 1, revokedAt: 1 })
sessionSchema.index({ familyId: 1 })

module.exports = mongoose.models.Session ||
  mongoose.model('Session', sessionSchema)