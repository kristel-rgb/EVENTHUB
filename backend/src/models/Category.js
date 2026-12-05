const mongoose = require('mongoose')

const categorySchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'El nombre de la categoría es obligatorio.'],
    trim: true,
    minlength: 1,
  },
  slug: {
    type: String,
    required: [true, 'El slug de la categoría es obligatorio.'],
    trim: true,
    lowercase: true,
    match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'El slug debe usar minúsculas, números y guiones.'],
  },
  order: { type: Number, min: 0, validate: Number.isInteger },
}, { timestamps: false })

categorySchema.index({ slug: 1 }, { unique: true })
categorySchema.index({ name: 1 }, { unique: true, collation: { locale: 'en', strength: 1 } })

module.exports = mongoose.models.Category || mongoose.model('Category', categorySchema)
