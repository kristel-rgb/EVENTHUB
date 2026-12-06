const service = require('../services/admin-reviews.service')

async function listReviews(req, res, next) {
  try {
    const result = await service.listReviews(req.query)
    return res.status(200).json(result)
  } catch (error) {
    next(error)
  }
}

async function updateReview(req, res, next) {
  try {
    const result = await service.updateReview(
      req.params.id,
      req.body,
      req.user._id
    )

    return res.status(200).json(result)
  } catch (error) {
    next(error)
  }
}

module.exports = {
  listReviews,
  updateReview,
}