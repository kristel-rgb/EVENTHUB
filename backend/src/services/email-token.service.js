const EmailToken = require('../models/EmailToken')
const AppError = require('../utils/app-error')
const {
  generateRandomToken,
  hashToken,
} = require('../utils/auth-tokens')

const expirationTimes = {
  verify: 24 * 60 * 60 * 1000,
  reset: 30 * 60 * 1000,
  invite: 48 * 60 * 60 * 1000,
}

async function createToken(userId, type) {
  const token = generateRandomToken()

  await EmailToken.updateMany(
    { user: userId, type, usedAt: null },
    { $set: { usedAt: new Date() } }
  )

  await EmailToken.create({
    user: userId,
    type,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + expirationTimes[type]),
  })

  return token
}

async function validateToken(token, types) {
  if (typeof token !== 'string' || !token) {
    throw new AppError(
      400,
      'TOKEN_INVALID',
      'El enlace no es válido.'
    )
  }

  const record = await EmailToken.findOne({
    tokenHash: hashToken(token),
    type: { $in: types },
  })

  if (!record) {
    throw new AppError(
      400,
      'TOKEN_INVALID',
      'El enlace no es válido.'
    )
  }

  if (record.usedAt) {
    throw new AppError(
      400,
      'TOKEN_USED',
      'El enlace ya fue utilizado.'
    )
  }

  if (record.expiresAt <= new Date()) {
    throw new AppError(
      400,
      'TOKEN_EXPIRED',
      'El enlace ha expirado.'
    )
  }

  return record
}

async function consumeToken(token, types) {
  const record = await validateToken(token, types)

  const consumed = await EmailToken.findOneAndUpdate(
    {
      _id: record._id,
      usedAt: null,
      expiresAt: { $gt: new Date() },
    },
    { $set: { usedAt: new Date() } },
    { new: true }
  )

  if (!consumed) {
    throw new AppError(
      400,
      'TOKEN_INVALID',
      'El enlace ya no está disponible.'
    )
  }

  return consumed
}

module.exports = {
  createToken,
  validateToken,
  consumeToken,
}