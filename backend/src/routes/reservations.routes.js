const express = require('express')
const asyncHandler = require('../utils/async-handler')
const service = require('../services/reservations.service')
const { authenticate, authorize } = require('../middlewares/auth')
const { organizerAccess } = require('../middlewares/organizer-access')
const v = require('../validators/reservations.validators')

const router = express.Router()

// ---------- Comprar (API 2.5) ----------
router.post('/events/:id/reservations', authenticate, authorize('reservations:create'), v.validateId(), v.validateReservationInput,
  asyncHandler(async (req, res) => res.status(201).json(await service.reserve(req.params.id, req.reservationInput, req.user))))

// ---------- Cliente (API 2.6 y 2.12) ----------
router.get('/me/tickets', authenticate, authorize('tickets:read:own'),
  asyncHandler(async (req, res) => res.json(await service.myTickets(req.user))))

router.get('/me/reservations', authenticate, authorize('reservations:read:own'), v.validateMyReservationsQuery,
  asyncHandler(async (req, res) => res.json(await service.myReservations(req.user, req.reservationStatus))))

router.post('/me/reservations/:id/cancel', authenticate, authorize('reservations:cancel:own'), v.validateId(),
  asyncHandler(async (req, res) => res.json(await service.cancelMine(req.params.id, req.user))))

router.post('/me/reservations/:id/resend', authenticate, authorize('reservations:read:own'), v.validateId(),
  asyncHandler(async (req, res) => res.json(await service.resendMine(req.params.id, req.user))))

// ---------- Organizador (API 2.12) ----------
const organizerReservations = organizerAccess('reservations:read:own-events', 'reservations:read:all')

router.get('/organizer/reservations', authenticate, organizerReservations, v.validateOrganizerReservationsQuery,
  asyncHandler(async (req, res) => res.json(await service.organizerList(req.organizerReservationsQuery, req.user))))

router.get('/organizer/reservations/:id', authenticate, organizerReservations, v.validateId(),
  asyncHandler(async (req, res) => res.json(await service.organizerDetail(req.params.id, req.user))))

router.post('/organizer/reservations/:id/cancel', authenticate, organizerReservations, v.validateId(),
  asyncHandler(async (req, res) => res.json(await service.cancelForOrganizer(req.params.id, req.user))))

router.post('/organizer/reservations/:id/resend', authenticate, organizerReservations, v.validateId(),
  asyncHandler(async (req, res) => res.json(await service.resendForOrganizer(req.params.id, req.user))))

module.exports = router
