const express = require('express')
const AppError = require('../utils/app-error')
const controller = require('../controllers/event-management.controller')
const { authenticate, authorize } = require('../middlewares/auth')
const {
  validateEventId,
  validateEventInput,
  validateOrganizerEventsQuery,
} = require('../validators/event-management.validators')

const router = express.Router()

function authorizeEventAction(organizerPermission) {
  return function authorizeOrganizerOrAdmin(req, res, next) {
    if (req.user.role !== 'organizer' && req.user.role !== 'admin') {
      return next(new AppError(403, 'FORBIDDEN', 'No tenés permiso para realizar esta acción.'))
    }
    const permission = req.user.role === 'admin' ? 'events:manage' : organizerPermission
    return authorize(permission)(req, res, next)
  }
}

router.get(
  '/organizer/events',
  authenticate,
  authorizeEventAction('events:read:own'),
  validateOrganizerEventsQuery,
  controller.listOrganizerEvents,
)
router.post(
  '/events',
  authenticate,
  authorizeEventAction('events:create'),
  validateEventInput,
  controller.createEvent,
)
router.patch(
  '/events/:id',
  authenticate,
  authorizeEventAction('events:update:own'),
  validateEventId,
  validateEventInput,
  controller.updateEvent,
)
router.post(
  '/events/:id/publish',
  authenticate,
  authorizeEventAction('events:update:own'),
  validateEventId,
  controller.publishEvent,
)
router.post(
  '/events/:id/duplicate',
  authenticate,
  authorizeEventAction('events:create'),
  validateEventId,
  controller.duplicateEvent,
)
router.post(
  '/events/:id/cancel',
  authenticate,
  authorizeEventAction('events:update:own'),
  validateEventId,
  controller.cancelEvent,
)
router.delete(
  '/events/:id',
  authenticate,
  authorizeEventAction('events:update:own'),
  validateEventId,
  controller.deleteDraftEvent,
)

module.exports = router
