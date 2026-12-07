const express = require('express')
const asyncHandler = require('../utils/async-handler')
const reports = require('../services/reports.service')
const { feedFor } = require('../services/feed.service')
const { createUploadIntent } = require('../../../cloud/storage')
const { authenticate, authorize } = require('../middlewares/auth')
const { organizerAccess } = require('../middlewares/organizer-access')
const { validateId, validationError } = require('../validators/reservations.validators')

const router = express.Router()
const reportAccess = organizerAccess('stats:read:own', 'stats:read:all')

// ---------- Inicio del cliente (API 2.15) ----------
router.get('/me/feed', authenticate,
  asyncHandler(async (req, res) => res.json(await feedFor(req.user._id))))

// ---------- Subir imagen del evento a S3 (API 2.11) ----------
const UPLOAD_ERRORS = {
  EMPTY_FILE: 'El archivo está vacío.',
  INVALID_FILE_TYPE: 'Solo se aceptan imágenes JPG, PNG o WebP.',
  FILE_TOO_LARGE: 'La imagen pesa más de 5 MB.',
}

router.post('/files/upload-intent', authenticate, authorize('files:upload'),
  asyncHandler(async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {}
    try {
      res.json(await createUploadIntent(String(body.contentType || ''), Number(body.size) || 0))
    } catch (error) {
      if (UPLOAD_ERRORS[error.message]) throw validationError({ file: UPLOAD_ERRORS[error.message] })
      throw error
    }
  }))

// ---------- Reportes (API 2.19) ----------
function validateReportInput(req, res, next) {
  const body = req.body && typeof req.body === 'object' ? req.body : {}
  const details = {}
  if (!['organizer-summary', 'event-reservations'].includes(body.type)) details.type = 'Elegí el tipo de reporte.'
  if (!['csv', 'pdf'].includes(body.format)) details.format = 'Elegí CSV o PDF.'
  if (Object.keys(details).length) return next(validationError(details))
  req.reportInput = {
    type: body.type,
    format: body.format,
    eventId: typeof body.eventId === 'string' ? body.eventId : null,
    period: [7, 30, 90].includes(Number(body.period)) ? Number(body.period) : 30,
    organizer: typeof body.organizer === 'string' ? body.organizer : null,
  }
  return next()
}

router.post('/reports', authenticate, reportAccess, validateReportInput,
  asyncHandler(async (req, res) => res.status(202).json(await reports.create(req.reportInput, req.user))))

router.get('/reports', authenticate, reportAccess,
  asyncHandler(async (req, res) => res.json(await reports.listMine(req.user))))

router.get('/reports/:id', authenticate, reportAccess, validateId(),
  asyncHandler(async (req, res) => res.json(await reports.get(req.params.id, req.user))))

module.exports = router
