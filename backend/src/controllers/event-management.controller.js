const service = require('../services/event-management.service')

function asyncHandler(handler) {
  return function handleAsync(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next)
  }
}

const listOrganizerEvents = asyncHandler(async (req, res) => {
  res.json(await service.listOrganizerEvents(req.organizerEventsQuery, req.user))
})

const createEvent = asyncHandler(async (req, res) => {
  res.status(201).json(await service.createEvent(req.eventInput, req.user))
})

const updateEvent = asyncHandler(async (req, res) => {
  res.json(await service.updateEvent(req.params.id, req.eventInput, req.user))
})

const publishEvent = asyncHandler(async (req, res) => {
  res.json(await service.publishEvent(req.params.id, req.user))
})

const duplicateEvent = asyncHandler(async (req, res) => {
  res.status(201).json(await service.duplicateEvent(req.params.id, req.user))
})

const cancelEvent = asyncHandler(async (req, res) => {
  res.json(await service.cancelEvent(req.params.id, req.user))
})

const deleteDraftEvent = asyncHandler(async (req, res) => {
  await service.deleteDraftEvent(req.params.id, req.user)
  res.status(204).end()
})

module.exports = {
  cancelEvent,
  createEvent,
  deleteDraftEvent,
  duplicateEvent,
  listOrganizerEvents,
  publishEvent,
  updateEvent,
}
