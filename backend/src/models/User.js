const mongoose = require('mongoose')

const { Schema } = mongoose
const provinces = ['San José', 'Alajuela', 'Cartago', 'Heredia', 'Guanacaste', 'Puntarenas', 'Limón']

const addressSchema = new Schema({
  province: { type: String, enum: provinces, required: true, trim: true },
  canton: { type: String, required: true, trim: true },
  line: { type: String, trim: true, default: '' },
}, { _id: false })

const userSchema = new Schema({
  name: {
    type: String,
    required: [true, 'El nombre es obligatorio.'],
    trim: true,
  },
  username: {
    type: String,
    required: [true, 'El nombre de usuario es obligatorio.'],
    trim: true,
    minlength: [4, 'El nombre de usuario debe tener al menos 4 caracteres.'],
    maxlength: [20, 'El nombre de usuario no puede superar 20 caracteres.'],
    match: [/^[a-zA-Z0-9._]+$/, 'El nombre de usuario solo puede contener letras, números, puntos y guiones bajos.'],
  },
  email: {
    type: String,
    required: [true, 'El correo electrónico es obligatorio.'],
    trim: true,
    lowercase: true,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'El correo electrónico no es válido.'],
  },
  role: {
    type: String,
    enum: {
      values: ['attendee', 'organizer', 'admin'],
      message: 'El rol debe ser attendee, organizer o admin.',
    },
    default: 'attendee',
    required: true,
  },
  permissions: {
    type: [{ type: String, trim: true }],
    default: [],
  },
  firstName: { type: String, required: true, trim: true },
  lastName1: { type: String, required: true, trim: true },
  lastName2: { type: String, trim: true, default: '' },
  organizationName: { type: String, trim: true, default: null },
  accountType: {
    type: String,
    enum: ['organization', 'venue', null],
    default: null,
  },
  phone: {
    type: String,
    trim: true,
    default: null,
    match: [/^\d{8}$/, 'El teléfono debe tener 8 dígitos.'],
  },
  idType: {
    type: String,
    enum: ['cedula', 'dimex', 'pasaporte'],
    default: null,
  },
  idNumber: {
    type: String,
    trim: true,
    default: undefined,
    validate: {
      validator(value) {
        if (!value) return true
        if (this.idType === 'cedula') return /^\d{9}$/.test(value)
        if (this.idType === 'dimex') return /^\d{11,12}$/.test(value)
        if (this.idType === 'pasaporte') return /^[a-zA-Z0-9]{6,20}$/.test(value)
        return false
      },
      message: 'El número de identificación no coincide con su tipo.',
    },
  },
  birthDate: {
    type: String,
    default: null,
    validate: {
      validator(value) {
        if (!value) return true
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
        const birthDate = new Date(`${value}T00:00:00Z`)
        if (Number.isNaN(birthDate.getTime()) || birthDate.toISOString().slice(0, 10) !== value) return false
        const today = new Date()
        const age = today.getUTCFullYear() - birthDate.getUTCFullYear()
          - (today < new Date(Date.UTC(today.getUTCFullYear(), birthDate.getUTCMonth(), birthDate.getUTCDate())) ? 1 : 0)
        return age >= 18
      },
      message: 'La fecha de nacimiento debe ser válida y la persona debe tener al menos 18 años.',
    },
  },
  address: { type: addressSchema, default: undefined },
  passwordHash: { type: String, required: true, default: '', select: false },
  googleId: { type: String, default: undefined, select: false },
  permissionOverrides: {
    granted: { type: [{ type: String, trim: true }], default: [] },
    revoked: { type: [{ type: String, trim: true }], default: [] },
  },
  status: {
    type: String,
    enum: ['active', 'disabled'],
    default: 'active',
    required: true,
  },
  emailVerified: { type: Boolean, default: false, required: true },
  lastLoginAt: { type: Date, default: null },
}, { timestamps: true })

userSchema.index({ email: 1 }, { unique: true })
userSchema.index(
  { username: 1 },
  { unique: true, sparse: true, collation: { locale: 'en', strength: 2 } },
)
userSchema.index({ idNumber: 1 }, { unique: true, sparse: true })
userSchema.index({ googleId: 1 }, { unique: true, sparse: true })
userSchema.index({ role: 1, status: 1 })

module.exports = mongoose.models.User || mongoose.model('User', userSchema)
