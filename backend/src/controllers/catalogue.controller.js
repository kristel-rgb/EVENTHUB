const service = require('../services/catalogue.service')

function asyncHandler(handler) {
  return function handleAsync(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next)
  }
}

const listCategories = asyncHandler(async (req, res) => {
  res.json(await service.listCategories())
})

const listLocations = asyncHandler(async (req, res) => {
  res.json(await service.listLocations())
})

const listEvents = asyncHandler(async (req, res) => {
  res.json(await service.listEvents(req.catalogueQuery))
})

const getEvent = asyncHandler(async (req, res) => {
  res.json(await service.getEvent(req.params.id, {
    preview: req.isPreview,
    user: req.user,
  }))
})

module.exports = { getEvent, listCategories, listEvents, listLocations }
