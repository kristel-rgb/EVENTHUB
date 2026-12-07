const User = require('../models/User')
const AppError = require('../utils/app-error')
const tokenService = require('./email-token.service')
const emailService = require('./email.service')

async function sendVerification(user) {
  if (user.emailVerified || user.status !== 'active') {
    return
  }

  const token = await tokenService.createToken(
    user._id,
    'verify'
  )

  await emailService.sendVerificationEmail(user, token)
}

async function resendVerification(email, userId) {
  const user = userId
    ? await User.findById(userId)
    : await User.findOne({
        email: email.trim().toLowerCase(),
      })

  if (!user) return

  await sendVerification(user)
}

async function verifyEmail(token) {
  const record = await tokenService.validateToken(
    token,
    ['verify']
  )

  const user = await User.findById(record.user)

  if (!user || user.status !== 'active') {
    throw new AppError(
      400,
      'TOKEN_INVALID',
      'El enlace no es válido.'
    )
  }

  await tokenService.consumeToken(token, ['verify'])

  user.emailVerified = true
  await user.save()

  return {
    email: user.email,
  }
}

module.exports = {
  sendVerification,
  resendVerification,
  verifyEmail,
}