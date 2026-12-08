const mongoose = require('mongoose')
const AppError = require('../utils/app-error')

const validationError = details => new AppError(400, 'VALIDATION_ERROR', 'Revisá los datos enviados.', details)

function validateId(param = 'id') {
  return function validateObjectId(req, res, next) {
    if (!mongoose.isObjectIdOrHexString(req.params[param])) {
      return next(new AppError(400, 'INVALID_ID', 'El identificador no es válido.'))
    }
    return next()
  }
}

/** POST /events/:id/reservations   { quantity, ticketType? } */
function validateReservationInput(req, res, next) {
  const body = req.body && typeof req.body === 'object' ? req.body : {}
  const quantity = typeof body.quantity === 'string' && /^\d+$/.test(body.quantity) ? Number(body.quantity) : body.quantity
  if (body.ticketType !== undefined && body.ticketType !== null && !mongoose.isObjectIdOrHexString(body.ticketType)) {
    return next(new AppError(400, 'INVALID_TICKET_TYPE', 'Elegí un tipo de entrada.'))
  }
  req.reservationInput = { quantity, ticketType: body.ticketType || null }
  return next()
}

/** GET /me/reservations?status= */
function validateMyReservationsQuery(req, res, next) {
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : ''
  if (status && !['pending', 'confirmed', 'cancelled'].includes(status)) {
    return next(validationError({ status: 'Debe ser pending, confirmed o cancelled.' }))
  }
  req.reservationStatus = status || null
  return next()
}

/** GET /organizer/reservations?event=&status=&q=&sort=&page=&limit=&organizer= */
function validateOrganizerReservationsQuery(req, res, next) {
  const read = key => (typeof req.query[key] === 'string' ? req.query[key].trim() : undefined)
  const details = {}
  const event = read('event') || null
  const status = read('status') || null
  const q = read('q') || null
  const sort = read('sort') || 'recent'
  const organizer = read('organizer') || null
  const page = read('page') === undefined ? 1 : Number(read('page'))
  const limit = read('limit') === undefined ? 20 : Number(read('limit'))

  if (event && !mongoose.isObjectIdOrHexString(event)) details.event = 'No es un identificador válido.'
  if (organizer && !mongoose.isObjectIdOrHexString(organizer)) details.organizer = 'No es un identificador válido.'
  if (status && !['confirmed', 'pending', 'cancelled'].includes(status)) details.status = 'Debe ser confirmed, pending o cancelled.'
  if (q && q.length > 120) details.q = 'Máximo 120 caracteres.'
  if (!['recent', 'oldest', 'total', 'quantity'].includes(sort)) details.sort = 'Debe ser recent, oldest, total o quantity.'
  if (!Number.isInteger(page) || page < 1) details.page = 'Debe ser un entero positivo.'
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) details.limit = 'Debe ser un entero entre 1 y 50.'
  if (Object.keys(details).length) return next(validationError(details))

  req.organizerReservationsQuery = { event, status, q, sort, page, limit, organizer }
  return next()
}

module.exports = { validateId, validateMyReservationsQuery, validateOrganizerReservationsQuery, validateReservationInput, validationError }
