const AppError = require('../utils/app-error')
const repository = require('../repositories/auth.repository')
const { verifyAccessToken } = require('../utils/auth-tokens')
const { getEffectivePermissions } = require('../config/permissions')

const roles = new Set(['attendee', 'organizer', 'admin'])

async function authenticate(req, res, next) {
  if (process.env.NODE_ENV === 'test') {
    const id = req.get('x-test-user-id')
    const role = req.get('x-test-user-role')
    const permissionsHeader = req.get('x-test-user-permissions')

    if (id && roles.has(role)) {
      req.user = {
        _id: id,
        role,
        permissions: permissionsHeader
          ? permissionsHeader.split(',').map(p => p.trim()).filter(Boolean)
          : [],
      }

      return next()
    }
  }

  const authorization = req.get('Authorization')

  if (!authorization || !authorization.startsWith('Bearer ')) {
    return next(new AppError(
      401,
      'UNAUTHORIZED',
      'Debés iniciar sesión.'
    ))
  }

  const token = authorization.slice(7)

  try {
    const payload = verifyAccessToken(token)

    if (payload.type !== 'access' || !payload.sid || !payload.sub) {
      throw new AppError(
        401,
        'UNAUTHORIZED',
        'Token no válido.'
      )
    }

    const session = await repository.findSessionById(payload.sid)

    if (
      !session ||
      session.revokedAt ||
      session.expiresAt <= new Date() ||
      String(session.user) !== payload.sub
    ) {
      throw new AppError(
        401,
        'SESSION_EXPIRED',
        'La sesión ha expirado.'
      )
    }

    const user = await repository.findUserById(payload.sub)

    if (!user || user.status !== 'active') {
      throw new AppError(
        401,
        'UNAUTHORIZED',
        'La cuenta no está disponible.'
      )
    }

    req.user = {
      _id: String(user._id),
      role: user.role,
      permissions: getEffectivePermissions(user),
      sessionId: String(session._id),
    }

    return next()
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return next(new AppError(
        401,
        'TOKEN_EXPIRED',
        'El token ha expirado.'
      ))
    }

    if (
      error.name === 'JsonWebTokenError' ||
      error.name === 'NotBeforeError'
    ) {
      return next(new AppError(
        401,
        'UNAUTHORIZED',
        'Token no válido.'
      ))
    }

    return next(error)
  }
}

function authorize(permission) {
  if (typeof permission !== 'string' || !permission.trim()) {
    throw new TypeError('authorize requiere un permiso no vacío.')
  }

  return function authorizePermission(req, res, next) {
    if (!req.user) {
      return next(new AppError(
        401,
        'UNAUTHORIZED',
        'Debés iniciar sesión.'
      ))
    }

    if (
      !Array.isArray(req.user.permissions) ||
      !req.user.permissions.includes(permission)
    ) {
      return next(new AppError(
        403,
        'FORBIDDEN',
        'No tenés permiso para realizar esta acción.'
      ))
    }

    return next()
  }
}

function authorizeRole(...allowedRoles) {
  return function (req, res, next) {
    if (!req.user) {
      return next(new AppError(
        401,
        'UNAUTHORIZED',
        'Debés iniciar sesión.'
      ))
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError(
        403,
        'FORBIDDEN',
        'No tenés permiso para realizar esta acción.'
      ))
    }

    next()
  }
}

module.exports = {
  authenticate,
  authorize,
  authorizeRole,
}