const express = require('express')
const mongoose = require('mongoose')
const AppError = require('../utils/app-error')
const asyncHandler = require('../utils/async-handler')
const service = require('../services/checkin.service')
const { authenticate } = require('../middlewares/auth')
const { organizerAccess } = require('../middlewares/organizer-access')
const { validateId, validationError } = require('../validators/reservations.validators')

const router = express.Router()
const canValidate = organizerAccess('tickets:validate:own-events', 'tickets:validate:own-events')

function validateCheckinQuery(req, res, next) {
  const event = typeof req.query.event === 'string' ? req.query.event.trim() : ''
  if (!mongoose.isObjectIdOrHexString(event)) return next(validationError({ event: 'Elegí un evento.' }))
  req.checkinEvent = event
  return next()
}

/** POST /tickets/validate   { event, qrValue? | code?, gate? } */
function validateScanInput(req, res, next) {
  const body = req.body && typeof req.body === 'object' ? req.body : {}
  const text = key => (typeof body[key] === 'string' ? body[key].trim() : '')
  const input = { event: text('event'), qrValue: text('qrValue'), code: text('code'), gate: text('gate').slice(0, 40) }
  if (!mongoose.isObjectIdOrHexString(input.event)) return next(validationError({ event: 'Elegí un evento.' }))
  if (!input.qrValue && !input.code) return next(validationError({ code: 'Escaneá el QR o escribí el código de la entrada.' }))
  if (input.qrValue.length > 200 || input.code.length > 40) {
    return next(new AppError(404, 'TICKET_INVALID', 'Este código no corresponde a ninguna entrada de EventHub.'))
  }
  req.scanInput = input
  return next()
}

router.get('/organizer/checkin/events', authenticate, canValidate,
  asyncHandler(async (req, res) => res.json(await service.checkinEvents(req.user, req.query.organizer))))

router.get('/organizer/checkin', authenticate, canValidate, validateCheckinQuery,
  asyncHandler(async (req, res) => res.json(await service.status(req.checkinEvent, req.user))))

router.post('/tickets/validate', authenticate, canValidate, validateScanInput,
  asyncHandler(async (req, res) => res.json(await service.validate(req.scanInput, req.user))))

router.post('/tickets/:id/undo-validation', authenticate, canValidate, validateId(),
  asyncHandler(async (req, res) => res.json(await service.undo(req.params.id, req.user))))

module.exports = router
