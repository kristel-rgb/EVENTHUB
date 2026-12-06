const service = require('../services/profile.service')

async function completeProfile(req, res, next) {
  try {
    const user = await service.completeProfile(
      req.user._id,
      req.body
    )

    return res.status(200).json(user)
  } catch (error) {
    next(error)
  }
}

module.exports = {
  completeProfile,
}