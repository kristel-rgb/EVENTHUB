const mongoose = require('mongoose')
const AppError = require('../utils/app-error')

const provinces = ['San José', 'Alajuela', 'Cartago', 'Heredia', 'Guanacaste', 'Puntarenas', 'Limón']
const accessibilityFeatures = ['wheelchair', 'parking', 'public_transport', 'sign_language']
const cancellationPolicies = ['until_start', '24h', '48h', '7d', 'none']
const editableFields = new Set([
  'name', 'category', 'summary', 'description', 'imageUrl', 'imageAlt', 'date', 'endDate',
  'doorsOpenMinutes', 'venueName', 'address', 'city', 'province', 'ticketTypes',
  'maxPerPurchase', 'cancellationPolicy', 'contactEmail', 'contactPhone', 'minAge',
  'accessibility', 'importantInfo',
])

function validationError(details) {
  return new AppError(400, 'VALIDATION_ERROR', 'Revisá los datos enviados.', details)
}

function parseIsoDate(value, field, details, nullable = false) {
  if (nullable && value === null) return null
  if (typeof value !== 'string') {
    details[field] = 'Debe ser una fecha ISO válida.'
    return undefined
  }
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value)
  const dateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
  const date = new Date(value)
  if (!dateOnly && !dateTime || Number.isNaN(date.getTime())) {
    details[field] = 'Debe ser una fecha ISO válida.'
    return undefined
  }
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  const calendarDate = new Date(Date.UTC(year, month - 1, day))
  if (
    calendarDate.getUTCFullYear() !== year
    || calendarDate.getUTCMonth() !== month - 1
    || calendarDate.getUTCDate() !== day
  ) {
    details[field] = 'Debe ser una fecha ISO válida.'
    return undefined
  }
  return date
}

function validateTicketTypes(ticketTypes, details) {
  if (!Array.isArray(ticketTypes) || ticketTypes.length > 6) {
    details.ticketTypes = 'Debe ser una lista de hasta 6 tipos de entrada.'
    return
  }
  if (ticketTypes.length === 0) return

  ticketTypes.forEach((ticketType, index) => {
    const prefix = `ticketTypes.${index}`
    if (!ticketType || typeof ticketType !== 'object' || Array.isArray(ticketType)) {
      details[prefix] = 'Debe ser un tipo de entrada válido.'
      return
    }
    if (typeof ticketType.name !== 'string' || ticketType.name.trim().length < 2 || ticketType.name.trim().length > 40) {
      details[`${prefix}.name`] = 'Debe tener entre 2 y 40 caracteres.'
    }
    if (!Number.isInteger(ticketType.price) || ticketType.price < 0) {
      details[`${prefix}.price`] = 'Debe ser un entero mayor o igual a cero.'
    }
    if (!Number.isInteger(ticketType.capacity) || ticketType.capacity < 1) {
      details[`${prefix}.capacity`] = 'Debe ser un entero mayor que cero.'
    }
    if (ticketType._id !== undefined && !mongoose.isObjectIdOrHexString(ticketType._id)) {
      details[`${prefix}._id`] = 'El identificador del tipo de entrada no es válido.'
    }
  })

  const names = ticketTypes.map(ticketType => (
    ticketType && typeof ticketType.name === 'string' ? ticketType.name.trim().toLocaleLowerCase() : ''
  ))
  if (names.some(Boolean) && new Set(names).size !== names.length) {
    details.ticketTypes = 'Los nombres de tipos de entrada deben ser únicos.'
  }
}

function validateEventInput(req, res, next) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return next(validationError({ body: 'Debe ser un objeto JSON.' }))
  }

  const isPartial = req.method === 'PATCH'
  const details = {}
  const input = Object.fromEntries(
    Object.entries(req.body).filter(([field]) => editableFields.has(field)),
  )

  if (Object.keys(input).length === 0) details.body = 'Incluí al menos un campo editable.'
  if (input.category === '') input.category = null
  if (!isPartial && (typeof input.name !== 'string' || input.name.trim().length < 3 || input.name.trim().length > 120)) {
    details.name = 'El nombre es obligatorio y debe tener entre 3 y 120 caracteres.'
  }
  if (input.name !== undefined && (typeof input.name !== 'string' || input.name.trim().length < 3 || input.name.trim().length > 120)) {
    details.name = 'Debe tener entre 3 y 120 caracteres.'
  }
  if (input.category !== undefined && input.category !== null && !mongoose.isObjectIdOrHexString(input.category)) {
    details.category = 'Debe ser un identificador de categoría válido.'
  }
  if (input.summary !== undefined && (typeof input.summary !== 'string' || input.summary.length > 160)) {
    details.summary = 'Debe ser un texto de hasta 160 caracteres.'
  }
  if (input.description !== undefined && typeof input.description !== 'string') {
    details.description = 'Debe ser un texto válido.'
  }
  for (const field of ['imageUrl', 'imageAlt']) {
    if (input[field] !== undefined && input[field] !== null && typeof input[field] !== 'string') {
      details[field] = 'Debe ser un texto o null.'
    }
  }
  if (input.imageUrl === '') input.imageUrl = null
  if (input.date !== undefined && input.date !== null) {
    if (input.date === '') {
      input.date = null
    } else {
      input.date = parseIsoDate(input.date, 'date', details)
      if (input.date && input.date <= new Date()) details.date = 'Debe ser una fecha futura.'
    }
  }
  if (input.endDate === '') input.endDate = null
  if (input.endDate !== undefined) input.endDate = parseIsoDate(input.endDate, 'endDate', details, true)
  if (input.endDate instanceof Date && input.date instanceof Date && input.endDate <= input.date) {
    details.endDate = 'Debe ser posterior a date.'
  }
  if (input.doorsOpenMinutes !== undefined
    && (!Number.isInteger(input.doorsOpenMinutes) || input.doorsOpenMinutes < 0 || input.doorsOpenMinutes > 240)) {
    details.doorsOpenMinutes = 'Debe ser un entero entre 0 y 240.'
  }
  if (input.maxPerPurchase !== undefined
    && (!Number.isInteger(input.maxPerPurchase) || input.maxPerPurchase < 1 || input.maxPerPurchase > 10)) {
    details.maxPerPurchase = 'Debe ser un entero entre 1 y 10.'
  }
  if (input.minAge !== undefined && ![0, 12, 15, 18].includes(input.minAge)) {
    details.minAge = 'Debe ser 0, 12, 15 o 18.'
  }
  if (input.province === '') delete input.province
  if (input.province !== undefined && !provinces.includes(input.province)) {
    details.province = 'Debe ser una provincia de Costa Rica válida.'
  }
  if (input.cancellationPolicy !== undefined && !cancellationPolicies.includes(input.cancellationPolicy)) {
    details.cancellationPolicy = 'La política de cancelación no es válida.'
  }
  if (input.contactEmail === '') delete input.contactEmail
  if (input.contactEmail !== undefined
    && (typeof input.contactEmail !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.contactEmail))) {
    details.contactEmail = 'Debe ser un correo electrónico válido.'
  }
  if (input.contactPhone === '') delete input.contactPhone
  if (input.contactPhone !== undefined
    && input.contactPhone !== null
    && (typeof input.contactPhone !== 'string' || !/^\d{8}$/.test(input.contactPhone))) {
    details.contactPhone = 'Debe contener 8 dígitos.'
  }
  if (input.accessibility !== undefined
    && (!Array.isArray(input.accessibility) || input.accessibility.some(value => !accessibilityFeatures.includes(value)))) {
    details.accessibility = 'Incluí solo opciones de accesibilidad válidas.'
  }
  for (const field of ['venueName', 'address', 'city', 'importantInfo']) {
    if (input[field] !== undefined && input[field] !== null && typeof input[field] !== 'string') {
      details[field] = 'Debe ser un texto válido.'
    }
  }
  if (input.ticketTypes !== undefined) validateTicketTypes(input.ticketTypes, details)
  if (!Object.keys(input).length) details.body = 'Incluí al menos un campo editable.'
  if (Object.keys(details).length) return next(validationError(details))

  req.eventInput = input
  return next()
}

function validateOrganizerEventsQuery(req, res, next) {
  const details = {}
  const read = field => {
    const value = req.query[field]
    if (value === undefined) return undefined
    if (typeof value !== 'string') {
      details[field] = 'Debe ser un valor válido.'
      return undefined
    }
    return value.trim()
  }
  const status = read('status')
  const q = read('q')
  const sort = read('sort') || 'date'
  const pageValue = read('page')
  const limitValue = read('limit')
  const page = pageValue === undefined ? 1 : Number(pageValue)
  const limit = limitValue === undefined ? 12 : Number(limitValue)

  if (status && !['published', 'draft', 'finished', 'cancelled'].includes(status)) {
    details.status = 'Debe ser published, draft, finished o cancelled.'
  }
  if (q !== undefined && (!q || q.length > 120)) details.q = 'Debe tener entre 1 y 120 caracteres.'
  if (!['date', 'recent', 'occupancy', 'revenue'].includes(sort)) {
    details.sort = 'Debe ser date, recent, occupancy o revenue.'
  }
  if (pageValue !== undefined && (!/^[1-9]\d*$/.test(pageValue) || !Number.isSafeInteger(page))) {
    details.page = 'Debe ser un entero positivo.'
  }
  if (limitValue !== undefined && (!/^[1-9]\d*$/.test(limitValue) || !Number.isSafeInteger(limit) || limit > 50)) {
    details.limit = 'Debe ser un entero entre 1 y 50.'
  }
  if (Object.keys(details).length) return next(validationError(details))

  req.organizerEventsQuery = { status, q, sort, page, limit }
  return next()
}

function validateEventId(req, res, next) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    return next(new AppError(400, 'INVALID_ID', 'El identificador no es válido.'))
  }
  return next()
}

module.exports = { validateEventId, validateEventInput, validateOrganizerEventsQuery }
