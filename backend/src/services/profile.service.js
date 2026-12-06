const User = require('../models/User')
const AppError = require('../utils/app-error')
const { serializeUser } = require('../utils/user-serializer')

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

module.exports = {
  completeProfile,
}