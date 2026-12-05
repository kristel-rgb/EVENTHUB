const express = require('express')
const controller = require('../controllers/catalogue.controller')
const { authenticate } = require('../middlewares/auth')
const {
  validateEventId,
  validateEventListQuery,
  validatePreviewQuery,
} = require('../validators/catalogue.validators')

const router = express.Router()

function authenticatePreview(req, res, next) {
  if (req.isPreview) return authenticate(req, res, next)
  return next()
}

router.get('/categories', controller.listCategories)
router.get('/locations', controller.listLocations)
router.get('/events', validateEventListQuery, controller.listEvents)
router.get(
  '/events/:id',
  validateEventId,
  validatePreviewQuery,
  authenticatePreview,
  controller.getEvent,
)

module.exports = router
