const passwordService = require('../services/password.service')
const verificationService = require('../services/verification.service')

async function forgotPassword(req, res, next) {
  try {
    await passwordService.forgotPassword(req.body.email)
    return res.status(204).send()
  } catch (error) {
    next(error)
  }
}

async function checkResetToken(req, res, next) {
  try {
    const result = await passwordService.checkResetToken(
      req.query.token
    )

    return res.status(200).json(result)
  } catch (error) {
    next(error)
  }
}

async function resetPassword(req, res, next) {
  try {
    const result = await passwordService.resetPassword(
      req.body.token,
      req.body.password
    )

    return res.status(200).json(result)
  } catch (error) {
    next(error)
  }
}

async function verifyEmail(req, res, next) {
  try {
    const result = await verificationService.verifyEmail(
      req.body.token
    )

    return res.status(200).json(result)
  } catch (error) {
    next(error)
  }
}

async function resendVerification(req, res, next) {
  try {
    await verificationService.resendVerification(
      req.body?.email,
      req.user?._id
    )

    return res.status(204).send()
  } catch (error) {
    next(error)
  }
}

module.exports = {
  forgotPassword,
  checkResetToken,
  resetPassword,
  verifyEmail,
  resendVerification,
}