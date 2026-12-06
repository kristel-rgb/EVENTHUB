const mongoose = require('mongoose')

const { Schema } = mongoose

const auditLogSchema = new Schema({
  actor: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  action: {
    type: String,
    required: true,
  },
  resource: {
    type: String,
    required: true,
  },
  resourceId: {
    type: Schema.Types.ObjectId,
    required: true,
  },
  changes: {
    type: Schema.Types.Mixed,
    default: {},
  },
}, { timestamps: true })

module.exports = mongoose.models.AuditLog ||
  mongoose.model('AuditLog', auditLogSchema)