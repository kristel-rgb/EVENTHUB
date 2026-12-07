const bcrypt = require('bcryptjs')
const crypto = require('crypto')
const repository = require('../repositories/auth.repository')
const AppError = require('../utils/app-error')
const { serializeUser } = require('../utils/user-serializer')
const {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  hashToken,
} = require('../utils/auth-tokens')
const verificationService = require('./verification.service')

async function register(data) {
  const existingEmail = await repository.findUserByIdentifier(data.email)
  const existingUsername = await repository.findUserByIdentifier(data.username)

  if (existingEmail || existingUsername) {
    throw new AppError(
      409,
      'USER_ALREADY_EXISTS',
      'El correo o nombre de usuario ya está registrado.'
    )
  }

  const passwordHash = await bcrypt.hash(data.password, 12)

  const user = await repository.createUser({
    firstName: data.firstName,
    lastName1: data.lastName1,
    lastName2: data.lastName2 || '',
    name: `${data.firstName} ${data.lastName1}`,
    username: data.username,
    email: data.email,
    phone: data.phone,
    idType: data.idType,
    idNumber: data.idNumber,
    birthDate: data.birthDate,
    address: {
      province: data.province,
      canton: data.canton,
      line: data.addressLine || '',
    },
    passwordHash,
    role: 'attendee',
    emailVerified: false,
  })

  try {
    await verificationService.sendVerification(user)
  } catch (error) {
    console.error('No se pudo enviar el correo de verificación:', error.name)
  }

  return serializeUser(user)
}

async function createSession(user, familyId = crypto.randomUUID()) {
  const refreshToken = generateRefreshToken(user._id)
  const payload = verifyRefreshToken(refreshToken)

  const session = await repository.createSession({
    user: user._id,
    refreshTokenHash: hashToken(refreshToken),
    familyId,
    expiresAt: new Date(payload.exp * 1000),
  })

  const accessToken = generateAccessToken(user._id, session._id)
  const accessPayload = require('jsonwebtoken').decode(accessToken)

  return {
    accessToken,
    refreshToken,
    expiresAt: new Date(accessPayload.exp * 1000).toISOString(),
    user: serializeUser(user),
    session,
  }
}

async function login(identifier, password) {
  const user = await repository.findUserByIdentifier(identifier)

  if (
    !user ||
    !user.passwordHash ||
    !(await bcrypt.compare(password, user.passwordHash))
  ) {
    throw new AppError(
      401,
      'INVALID_CREDENTIALS',
      'Correo, usuario o contraseña incorrectos.'
    )
  }

  if (user.status !== 'active') {
    throw new AppError(
      403,
      'ACCOUNT_DISABLED',
      'La cuenta está deshabilitada.'
    )
  }

  user.lastLoginAt = new Date()
  await user.save()

  return createSession(user)
}

async function refresh(token) {
  const invalidSession = new AppError(
    401,
    'SESSION_EXPIRED',
    'La sesión ha expirado.'
  )

  if (!token) throw invalidSession

  let payload

  try {
    payload = verifyRefreshToken(token)
  } catch {
    throw invalidSession
  }

  if (payload.type !== 'refresh') throw invalidSession

  const session = await repository.findSessionByToken(hashToken(token))

  if (!session || session.expiresAt <= new Date()) {
    throw invalidSession
  }

  if (session.revokedAt) {
    await repository.markTokenReuse(
        session._id,
        session.familyId
    )
    throw invalidSession
  }

  const user = await repository.findUserById(session.user)

  if (
    !user ||
    user.status !== 'active' ||
    String(user._id) !== payload.sub
  ) {
    throw invalidSession
  }

  const revoked = await repository.revokeSession(session._id)

    if (!revoked) {
        await repository.markTokenReuse(
            session._id,
            session.familyId
        )
        throw invalidSession
    }

  const result = await createSession(user, session.familyId)

    session.revokedAt = revoked.revokedAt
    session.replacedBy = result.session._id
    await session.save()

    const activeSession = await repository.findSessionById(
        result.session._id
        )

        const previousSession = await repository.findSessionById(
        session._id
        )

        if (
        !activeSession ||
        activeSession.revokedAt ||
        previousSession?.reuseDetectedAt
        ) {
        await repository.revokeFamily(session.familyId)
        throw invalidSession
        }

        return result
}

async function logout(token, sessionId) {
  if (token) {
    const session = await repository.findSessionByToken(hashToken(token))

    if (session) {
      await repository.revokeFamily(session.familyId)
    }
  }

  if (sessionId) {
    await repository.revokeSession(sessionId)
  }
}

async function getMe(userId) {
  const user = await repository.findUserById(userId)

  if (!user || user.status !== 'active') {
    throw new AppError(401, 'UNAUTHORIZED', 'Sesión no válida.')
  }

  return serializeUser(user)
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  getMe,
  createSession,
}