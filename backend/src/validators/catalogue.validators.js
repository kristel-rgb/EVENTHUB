const mongoose = require('mongoose')
const AppError = require('../utils/app-error')

const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/
const dateTimePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/

function invalidQuery(details) {
  return new AppError(400, 'INVALID_QUERY', 'Revisá los filtros enviados.', details)
}

function readString(value, field, details, { trim = true } = {}) {
  if (value === undefined) return undefined
  if (typeof value !== 'string') {
    details[field] = 'Debe ser un texto válido.'
    return undefined
  }
  const parsed = trim ? value.trim() : value
  if (!parsed) details[field] = 'No puede estar vacío.'
  return parsed
}

function parseIsoDate(value, field, details) {
  const parsed = readString(value, field, details)
  if (parsed === undefined || details[field]) return undefined
  if (!dateOnlyPattern.test(parsed) && !dateTimePattern.test(parsed)) {
    details[field] = 'Debe ser una fecha ISO válida.'
    return undefined
  }
  const [year, month, day] = parsed.slice(0, 10).split('-').map(Number)
  const calendarDate = new Date(Date.UTC(year, month - 1, day))
  if (
    calendarDate.getUTCFullYear() !== year
    || calendarDate.getUTCMonth() !== month - 1
    || calendarDate.getUTCDate() !== day
  ) {
    details[field] = 'Debe ser una fecha ISO válida.'
    return undefined
  }
  const date = new Date(parsed)
  if (Number.isNaN(date.getTime())) {
    details[field] = 'Debe ser una fecha ISO válida.'
    return undefined
  }
  return date
}

function parseInteger(value, field, defaultValue, maximum, details) {
  if (value === undefined) return defaultValue
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    details[field] = 'Debe ser un número entero positivo.'
    return defaultValue
  }
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || (maximum && parsed > maximum)) {
    details[field] = maximum
      ? `No puede superar ${maximum}.`
      : 'Debe ser un número entero válido.'
    return defaultValue
  }
  return parsed
}

function validateEventListQuery(req, res, next) {
  const details = {}
  const q = readString(req.query.q, 'q', details)
  const category = readString(req.query.category, 'category', details)
  const location = readString(req.query.location, 'location', details)
  const price = readString(req.query.price, 'price', details)
  const sort = readString(req.query.sort, 'sort', details)
  const from = parseIsoDate(req.query.from, 'from', details)
  const to = parseIsoDate(req.query.to, 'to', details)
  const page = parseInteger(req.query.page, 'page', 1, null, details)
  const limit = parseInteger(req.query.limit, 'limit', 12, 50, details)

  if (q && q.length > 120) details.q = 'No puede superar 120 caracteres.'
  if (category && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category)) {
    details.category = 'Debe ser el slug válido de una categoría.'
  }
  if (price && !['free', 'paid'].includes(price)) details.price = 'Debe ser free o paid.'
  if (sort && !['date', 'price_asc', 'price_desc', 'popular'].includes(sort)) {
    details.sort = 'Debe ser date, price_asc, price_desc o popular.'
  }
  if (from && to && from > to) details.to = 'Debe ser igual o posterior a from.'
  if (Object.keys(details).length) return next(invalidQuery(details))

  req.catalogueQuery = { q, category, location, price, sort: sort || 'date', from, to, page, limit }
  return next()
}

function validateEventId(req, res, next) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    return next(new AppError(400, 'INVALID_ID', 'El identificador no es válido.'))
  }
  return next()
}

function validatePreviewQuery(req, res, next) {
  if (req.query.preview !== undefined && req.query.preview !== '1') {
    return next(invalidQuery({ preview: 'Solo se acepta el valor 1.' }))
  }
  req.isPreview = req.query.preview === '1'
  return next()
}

module.exports = { validateEventId, validateEventListQuery, validatePreviewQuery }
