const bcrypt = require('bcryptjs')
const User = require('../models/User')
const AppError = require('../utils/app-error')
const repository = require('../repositories/auth.repository')
const tokenService = require('./email-token.service')
const emailService = require('./email.service')

async function forgotPassword(email) {
  const user = await User.findOne({
    email: email.trim().toLowerCase(),
    status: 'active',
  }).select('+passwordHash')

  if (!user) return

  const type = user.passwordHash ? 'reset' : 'invite'
  const token = await tokenService.createToken(user._id, type)

  if (type === 'invite') {
    await emailService.sendInvitationEmail(user, token)
  } else {
    await emailService.sendPasswordResetEmail(user, token)
  }
}

async function checkResetToken(token) {
  const record = await tokenService.validateToken(
    token,
    ['reset', 'invite']
  )

  const user = await User.findById(record.user)

  if (!user || user.status !== 'active') {
    throw new AppError(
      400,
      'TOKEN_INVALID',
      'El enlace no es válido.'
    )
  }

  return {
    kind: record.type,
    name: user.name,
    username: user.username,
    expiresAt: record.expiresAt,
  }
}

async function resetPassword(token, password) {
  const record = await tokenService.validateToken(
    token,
    ['reset', 'invite']
  )

  const user = await User.findById(record.user)
    .select('+passwordHash')

  if (!user || user.status !== 'active') {
    throw new AppError(
      400,
      'TOKEN_INVALID',
      'El enlace no es válido.'
    )
  }

  const passwordHash = await bcrypt.hash(password, 12)

  await tokenService.consumeToken(token, ['reset', 'invite'])

  user.passwordHash = passwordHash

  if (record.type === 'invite') {
    user.emailVerified = true
  }

  await user.save()
  await repository.revokeUserSessions(user._id)
  await emailService.sendPasswordChangedEmail(user)

  return {
    username: user.username,
    kind: record.type,
  }
}

module.exports = {
  forgotPassword,
  checkResetToken,
  resetPassword,
}