const mongoose = require('mongoose')

const { Schema } = mongoose

const googleLoginCodeSchema = new Schema({
  user: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  codeHash: {
    type: String,
    required: true,
    unique: true,
    select: false,
  },
  isNewUser: {
    type: Boolean,
    default: false,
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

googleLoginCodeSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
)

module.exports = mongoose.models.GoogleLoginCode ||
  mongoose.model('GoogleLoginCode', googleLoginCodeSchema)