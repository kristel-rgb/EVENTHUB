const express = require('express')
const asyncHandler = require('../utils/async-handler')
const service = require('../services/organizer.service')
const { authenticate } = require('../middlewares/auth')
const { organizerAccess } = require('../middlewares/organizer-access')
const { validateId, validationError } = require('../validators/reservations.validators')

const router = express.Router()

function validatePeriod(req, res, next) {
  const raw = req.query.period === undefined ? '30' : String(req.query.period)
  if (!['7', '30', '90'].includes(raw)) return next(validationError({ period: 'Debe ser 7, 30 o 90.' }))
  req.statsPeriod = Number(raw)
  return next()
}

router.get('/organizer/stats', authenticate, organizerAccess('stats:read:own', 'stats:read:all'), validatePeriod,
  asyncHandler(async (req, res) => res.json(await service.getStats(req.statsPeriod, req.user, req.query.organizer))))

router.get('/organizer/events/:id', authenticate, organizerAccess('events:read:own', 'events:manage'), validateId(),
  asyncHandler(async (req, res) => res.json(await service.getOrganizerEvent(req.params.id, req.user))))

module.exports = router
