const Category = require('../models/Category')
const Event = require('../models/Event')
const AppError = require('../utils/app-error')

function generateSlug(name) {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

async function serializeCategory(category) {
  const events = await Event.countDocuments({
    category: category._id,
  })

  const published = await Event.countDocuments({
    category: category._id,
    status: 'published',
  })

  return {
    _id: String(category._id),
    name: category.name,
    slug: category.slug,
    events,
    published,
  }
}

async function listCategories() {
  const categories = await Category.find()
    .collation({ locale: 'es', strength: 1 })
    .sort({ name: 1 })

  return Promise.all(categories.map(serializeCategory))
}

async function validateName(name, id) {
  const slug = generateSlug(name)

  const filter = { slug }

  if (id) {
    filter._id = { $ne: id }
  }

  const existing = await Category.findOne(filter)

  if (existing || !slug) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Revisá los datos enviados.',
      { name: 'El nombre de la categoría no es válido o ya existe.' }
    )
  }

  return slug
}

async function createCategory(data) {
  const name = data.name.trim().replace(/\s+/g, ' ')
  const slug = await validateName(name)

  const category = await Category.create({
    name,
    slug,
  })

  return serializeCategory(category)
}

async function findCategory(id) {
  const category = await Category.findById(id)

  if (!category) {
    throw new AppError(
      404,
      'CATEGORY_NOT_FOUND',
      'No se encontró la categoría.'
    )
  }

  return category
}

async function updateCategory(id, data) {
  const category = await findCategory(id)

  const name = data.name.trim().replace(/\s+/g, ' ')
  const slug = await validateName(name, id)

  category.name = name
  category.slug = slug

  await category.save()

  return serializeCategory(category)
}

async function deleteCategory(id) {
  const category = await findCategory(id)

  const events = await Event.countDocuments({
    category: category._id,
  })

  if (events > 0) {
    throw new AppError(
      409,
      'CATEGORY_IN_USE',
      `La categoría está siendo utilizada por ${events} eventos.`
    )
  }

  await category.deleteOne()
}

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
}