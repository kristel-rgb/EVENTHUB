const express = require('express')
const asyncHandler = require('../utils/async-handler')
const service = require('../services/reviews.service')
const { authenticate, authorize } = require('../middlewares/auth')
const { validateId, validationError } = require('../validators/reservations.validators')

const router = express.Router()

function validateListQuery(req, res, next) {
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'recent'
  const page = req.query.page === undefined ? 1 : Number(req.query.page)
  const limit = req.query.limit === undefined ? 5 : Number(req.query.limit)
  const details = {}
  if (!['recent', 'best', 'worst'].includes(sort)) details.sort = 'Debe ser recent, best o worst.'
  if (!Number.isInteger(page) || page < 1) details.page = 'Debe ser un entero positivo.'
  if (!Number.isInteger(limit) || limit < 1 || limit > 20) details.limit = 'Debe ser un entero entre 1 y 20.'
  if (Object.keys(details).length) return next(validationError(details))
  req.reviewsQuery = { sort, page, limit }
  return next()
}

/** { rating: 1-5, comment: 10-1000 caracteres } */
function validateReviewInput(req, res, next) {
  const body = req.body && typeof req.body === 'object' ? req.body : {}
  const rating = Number(body.rating)
  const comment = typeof body.comment === 'string' ? body.comment.trim() : ''
  const details = {}
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) details.rating = 'Elegí de 1 a 5 estrellas.'
  if (comment.length < 10) details.comment = 'Escribí al menos 10 caracteres.'
  else if (comment.length > 1000) details.comment = 'Máximo 1000 caracteres.'
  if (Object.keys(details).length) return next(validationError(details))
  req.reviewInput = { rating, comment }
  return next()
}

router.get('/events/:id/reviews', validateId(), validateListQuery,
  asyncHandler(async (req, res) => res.json(await service.list(req.params.id, req.reviewsQuery, await service.optionalUser(req)))))

router.post('/events/:id/reviews', authenticate, authorize('reviews:create'), validateId(), validateReviewInput,
  asyncHandler(async (req, res) => res.status(201).json(await service.create(req.params.id, req.reviewInput, req.user))))

router.patch('/reviews/:id', authenticate, authorize('reviews:update:own'), validateId(), validateReviewInput,
  asyncHandler(async (req, res) => res.json(await service.update(req.params.id, req.reviewInput, req.user))))

router.delete('/reviews/:id', authenticate, authorize('reviews:update:own'), validateId(),
  asyncHandler(async (req, res) => res.json(await service.remove(req.params.id, req.user))))

module.exports = router
