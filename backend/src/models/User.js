const mongoose = require('mongoose')

const { Schema } = mongoose

const addressSchema = new Schema({
  province: { type: String, trim: true },
  canton: { type: String, trim: true },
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
    trim: true,
    minlength: [4, 'El nombre de usuario debe tener al menos 4 caracteres.'],
    maxlength: [20, 'El nombre de usuario no puede superar 20 caracteres.'],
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
  firstName: { type: String, trim: true },
  lastName1: { type: String, trim: true },
  lastName2: { type: String, trim: true, default: '' },
  organizationName: { type: String, trim: true, default: null },
  phone: { type: String, trim: true, default: null },
  idType: {
    type: String,
    enum: ['cedula', 'dimex', 'pasaporte'],
    default: null,
  },
  idNumber: { type: String, trim: true, default: undefined },
  birthDate: { type: String, default: null },
  address: { type: addressSchema, default: undefined },
}, { timestamps: true })

userSchema.index({ email: 1 }, { unique: true })
userSchema.index(
  { username: 1 },
  { unique: true, sparse: true, collation: { locale: 'en', strength: 2 } },
)
userSchema.index({ idNumber: 1 }, { unique: true, sparse: true })

// La Persona 2 ampliará este modelo con passwordHash, estado, OAuth y datos de sesión.
// Los hashes y tokens deberán excluirse de las respuestas públicas.

module.exports = mongoose.models.User || mongoose.model('User', userSchema)
