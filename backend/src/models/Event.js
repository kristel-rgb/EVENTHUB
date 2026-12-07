const mongoose = require('mongoose')

const { Schema } = mongoose
const provinces = ['San José', 'Alajuela', 'Cartago', 'Heredia', 'Guanacaste', 'Puntarenas', 'Limón']

function publishedEvent() {
  return this.status === 'published'
}

const ticketTypeSchema = new Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 40,
  },
  price: { type: Number, required: true, min: 0, validate: Number.isInteger },
  capacity: { type: Number, required: true, min: 1, validate: Number.isInteger },
  available: {
    type: Number,
    required: true,
    min: 0,
    validate: [
      Number.isInteger,
      {
        validator(value) { return value <= this.capacity },
        message: 'Los espacios disponibles no pueden superar la capacidad.',
      },
    ],
  },
})

const eventSchema = new Schema({
  name: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
  description: {
    type: String,
    required: [publishedEvent, 'La descripción es obligatoria para publicar.'],
    default: '',
    trim: true,
    validate: {
      validator(value) { return !publishedEvent.call(this) || (typeof value === 'string' && value.length >= 40) },
      message: 'La descripción debe tener al menos 40 caracteres para publicar.',
    },
  },
  category: { type: Schema.Types.ObjectId, ref: 'Category', required: publishedEvent },
  imageUrl: { type: String, default: null },
  location: { type: String, required: publishedEvent, default: '', trim: true },
  date: { type: Date, required: publishedEvent },
  ticketTypes: {
    type: [ticketTypeSchema],
    default: [],
    validate: [
      {
        validator(types) {
          return !publishedEvent.call(this) || (types.length >= 1 && types.length <= 6)
        },
        message: 'Un evento publicado debe tener entre 1 y 6 tipos de entrada.',
      },
      {
        validator(types) {
          const names = types.map(type => (type.name || '').toLocaleLowerCase())
          return names.every(Boolean) && new Set(names).size === names.length
        },
        message: 'Los nombres de tipos de entrada deben ser únicos en el evento.',
      },
    ],
  },
  capacity: { type: Number, default: 0, min: 0, validate: Number.isInteger },
  availableSpots: { type: Number, default: 0, min: 0, validate: Number.isInteger },
  price: { type: Number, default: 0, min: 0, validate: Number.isInteger },
  ratingAvg: { type: Number, default: 0, min: 0, max: 5 },
  ratingCount: { type: Number, default: 0, min: 0, validate: Number.isInteger },
  cancellationPolicy: {
    type: String,
    enum: ['until_start', '24h', '48h', '7d', 'none'],
    default: '48h',
    required: true,
  },
  contactEmail: {
    type: String,
    required: [publishedEvent, 'El correo de contacto es obligatorio para publicar.'],
    trim: true,
    lowercase: true,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'El correo de contacto no es válido.'],
  },
  contactPhone: { type: String, trim: true, match: [/^\d{8}$/, 'El teléfono debe tener 8 dígitos.'] },
  status: {
    type: String,
    enum: ['draft', 'published', 'cancelled', 'finished'],
    default: 'draft',
    required: true,
  },
  organizer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  summary: { type: String, required: [publishedEvent, 'El resumen es obligatorio para publicar.'], default: '', trim: true, maxlength: 160 },
  imageAlt: { type: String, trim: true },
  venueName: { type: String, required: [publishedEvent, 'El lugar es obligatorio para publicar.'], trim: true },
  address: { type: String, trim: true },
  city: { type: String, required: [publishedEvent, 'La ciudad es obligatoria para publicar.'], trim: true },
  province: { type: String, enum: provinces, required: publishedEvent },
  endDate: {
    type: Date,
    default: null,
    validate: {
      validator(value) { return !value || !this.date || value > this.date },
      message: 'La fecha de finalización debe ser posterior al inicio.',
    },
  },
  doorsOpenMinutes: { type: Number, min: 0, max: 240, default: 30, validate: Number.isInteger },
  maxPerPurchase: { type: Number, min: 1, max: 10, default: 10, validate: Number.isInteger },
  minAge: { type: Number, enum: [0, 12, 15, 18], default: 0 },
  accessibility: {
    type: [{ type: String, enum: ['wheelchair', 'parking', 'public_transport', 'sign_language'] }],
    default: [],
  },
  importantInfo: { type: String, default: '' },
}, { timestamps: true })

eventSchema.pre('validate', function calculateTicketTotals() {
  if (this.imageUrl && !this.imageAlt) {
    this.invalidate('imageAlt', 'El texto alternativo es obligatorio cuando hay una imagen.')
  }
  if (!this.ticketTypes || this.ticketTypes.length === 0) return
  this.capacity = this.ticketTypes.reduce((sum, type) => sum + type.capacity, 0)
  this.availableSpots = this.ticketTypes.reduce((sum, type) => sum + type.available, 0)
  this.price = Math.min(...this.ticketTypes.map(type => type.price))
})

eventSchema.index({ status: 1, date: 1 })
eventSchema.index({ category: 1, status: 1, date: 1 })
eventSchema.index({ organizer: 1, date: -1 })
eventSchema.index({ organizer: 1, status: 1, updatedAt: -1 })
eventSchema.index({ location: 1 })
eventSchema.index({ name: 'text', location: 'text' })

module.exports = mongoose.models.Event || mongoose.model('Event', eventSchema)
