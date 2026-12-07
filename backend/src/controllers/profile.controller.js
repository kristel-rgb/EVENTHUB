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

async function updateProfile(req, res, next) {
  try {
    const user = await service.updateProfile(
      req.user._id,
      req.body
    )

    return res.status(200).json(user)
  } catch (error) {
    next(error)
  }
}

async function changePassword(req, res, next) {
  try {
    const result = await service.changePassword(
      req.user._id,
      req.user.sessionId,
      req.body
    )

    return res.status(200).json(result)
  } catch (error) {
    next(error)
  }
}

module.exports = {
  completeProfile,
  updateProfile,
  changePassword,
}