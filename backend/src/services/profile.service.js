const bcrypt = require('bcryptjs')
const User = require('../models/User')
const Session = require('../models/Session')
const AppError = require('../utils/app-error')
const { serializeUser } = require('../utils/user-serializer')
const { sendPasswordChangedEmail } = require('./email.service')

async function completeProfile(userId, data) {
  const user = await User.findById(userId)
    .select('+passwordHash')

  if (!user) {
    throw new AppError(
      404,
      'USER_NOT_FOUND',
      'No se encontró el usuario.'
    )
  }

  const existingUsername = await User.findOne({
    username: data.username,
    _id: { $ne: userId },
  }).collation({ locale: 'en', strength: 2 })

  if (existingUsername) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Revisá los datos enviados.',
      { username: 'El nombre de usuario ya está en uso.' }
    )
  }

  const existingId = await User.findOne({
    idNumber: data.idNumber,
    _id: { $ne: userId },
  })

  if (existingId) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Revisá los datos enviados.',
      { idNumber: 'La identificación ya está registrada.' }
    )
  }

  user.firstName = data.firstName
  user.lastName1 = data.lastName1
  user.lastName2 = data.lastName2 || ''
  user.name = user.organizationName ||
    `${data.firstName} ${data.lastName1}`
  user.username = data.username
  user.phone = data.phone
  user.idType = data.idType
  user.idNumber = data.idNumber
  user.birthDate = data.birthDate

  user.address = {
    province: data.province,
    canton: data.canton,
    line: data.addressLine || '',
  }

  await user.save()

  return serializeUser(user)
}

async function updateProfile(userId, data) {
  const user = await User.findById(userId)
    .select('+passwordHash')

  if (!user) {
    throw new AppError(
      404,
      'USER_NOT_FOUND',
      'No se encontró el usuario.'
    )
  }

  user.firstName = data.firstName
  user.lastName1 = data.lastName1
  user.lastName2 = data.lastName2 || ''
  user.phone = data.phone
  user.birthDate = data.birthDate

  user.address = {
    province: data.address.province,
    canton: data.address.canton,
    line: data.address.line || '',
  }

  if (user.role === 'organizer' && data.organizationName) {
    user.organizationName = data.organizationName
  }

  const fullName = [
    user.firstName,
    user.lastName1,
    user.lastName2,
  ].filter(Boolean).join(' ')

  user.name = user.role === 'organizer'
    ? user.organizationName || fullName
    : fullName

  await user.save()

  return serializeUser(user)
}

async function changePassword(userId, sessionId, data) {
  const user = await User.findById(userId)
    .select('+passwordHash')

  if (!user) {
    throw new AppError(
      404,
      'USER_NOT_FOUND',
      'No se encontró el usuario.'
    )
  }

  if (
    !user.passwordHash ||
    !(await bcrypt.compare(
      data.currentPassword,
      user.passwordHash
    ))
  ) {
    throw new AppError(
      400,
      'WRONG_PASSWORD',
      'La contraseña actual es incorrecta.',
      { currentPassword: 'Contraseña incorrecta.' }
    )
  }

  user.passwordHash = await bcrypt.hash(data.newPassword, 12)

  await user.save()

  const result = await Session.updateMany(
    {
      user: userId,
      _id: { $ne: sessionId },
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    },
    {
      $set: { revokedAt: new Date() },
    }
  )

  try {
    await sendPasswordChangedEmail(user)
  } catch (error) {
    console.error(
      'No se pudo enviar el aviso de contraseña:',
      error.name
    )
  }

  return {
    closedSessions: result.modifiedCount,
  }
}

module.exports = {
  completeProfile,
  updateProfile,
  changePassword,
}