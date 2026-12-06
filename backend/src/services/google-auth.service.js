const { OAuth2Client } = require('google-auth-library')
const User = require('../models/User')
const GoogleLoginCode = require('../models/GoogleLoginCode')
const AppError = require('../utils/app-error')
const authService = require('./auth.service')
const {
  generateRandomToken,
  hashToken,
} = require('../utils/auth-tokens')

function getGoogleClient() {
  return new OAuth2Client(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_CALLBACK_URL
  )
}

function getGoogleUrl(state) {
  return getGoogleClient().generateAuthUrl({
    scope: ['openid', 'email', 'profile'],
    state,
    prompt: 'select_account',
    access_type: 'online',
  })
}

async function generateUsername(email) {
  const base = email.split('@')[0]
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '')
    .padEnd(4, '0')
    .slice(0, 16)

  let username = base
  let counter = 1

  while (await User.exists({ username })
    .collation({ locale: 'en', strength: 2 })) {
    const suffix = String(counter++)
    username = base.slice(0, 20 - suffix.length) + suffix
  }

  return username
}

async function loginWithGoogle(code) {
  const client = getGoogleClient()
  const { tokens } = await client.getToken(code)

  const ticket = await client.verifyIdToken({
    idToken: tokens.id_token,
    audience: process.env.GOOGLE_CLIENT_ID,
  })

  const profile = ticket.getPayload()

  if (!profile?.email_verified || !profile.email || !profile.sub) {
    throw new AppError(
      403,
      'EMAIL_NOT_VERIFIED',
      'El correo de Google no está verificado.'
    )
  }

  const email = profile.email.toLowerCase()

  let user = await User.findOne({
    googleId: profile.sub,
  }).select('+passwordHash +googleId')

  let isNew = false

  if (!user) {
    user = await User.findOne({ email })
      .select('+passwordHash +googleId')
  }

  if (user) {
    if (user.status !== 'active') {
      throw new AppError(
        403,
        'ACCOUNT_DISABLED',
        'La cuenta está deshabilitada.'
      )
    }

    if (
      (user.googleId && user.googleId !== profile.sub) ||
      (!user.googleId &&
        (!user.emailVerified || user.role !== 'attendee'))
    ) {
      throw new AppError(
        409,
        'GOOGLE_ACCOUNT_CONFLICT',
        'No se pudo vincular la cuenta automáticamente.'
      )
    }

    user.googleId = profile.sub
    user.emailVerified = true
    await user.save()
  } else {
    const firstName = profile.given_name || 'Usuario'
    const lastNames = (profile.family_name || '')
      .trim().split(/\s+/).filter(Boolean)

    user = await User.create({
      firstName,
      lastName1: lastNames[0] || '',
      lastName2: lastNames.slice(1).join(' '),
      name: profile.name || firstName,
      username: await generateUsername(email),
      email,
      googleId: profile.sub,
      passwordHash: '',
      role: 'attendee',
      emailVerified: true,
    })

    isNew = true
  }

  const loginCode = generateRandomToken()

  await GoogleLoginCode.create({
    user: user._id,
    codeHash: hashToken(loginCode),
    isNewUser: isNew,
    expiresAt: new Date(Date.now() + 60000),
  })

  return loginCode
}

async function exchangeCode(code) {
  const loginCode = await GoogleLoginCode.findOneAndUpdate(
    {
      codeHash: hashToken(code),
      usedAt: null,
      expiresAt: { $gt: new Date() },
    },
    { $set: { usedAt: new Date() } },
    { new: true }
  )

  if (!loginCode) {
    throw new AppError(
      400,
      'GOOGLE_CODE_INVALID',
      'El código de acceso no es válido o ha expirado.'
    )
  }

  const user = await User.findById(loginCode.user)
    .select('+passwordHash')

  if (!user || user.status !== 'active') {
    throw new AppError(
      403,
      'ACCOUNT_DISABLED',
      'La cuenta no está disponible.'
    )
  }

  user.lastLoginAt = new Date()
  await user.save()

  const session = await authService.createSession(user)

  return {
    ...session,
    isNew: loginCode.isNewUser,
  }
}

module.exports = {
  getGoogleUrl,
  loginWithGoogle,
  exchangeCode,
}