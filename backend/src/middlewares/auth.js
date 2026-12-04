const AppError = require('../utils/app-error')

const roles = new Set(['attendee', 'organizer', 'admin'])

function authenticate(req, res, next) {
  // Solo las pruebas pueden simular identidad; nunca se confía en estos headers fuera de test.
  if (process.env.NODE_ENV === 'test') {
    const id = req.get('x-test-user-id')
    const role = req.get('x-test-user-role')
    const permissionsHeader = req.get('x-test-user-permissions')

    if (id && roles.has(role)) {
      req.user = {
        _id: id,
        role,
        permissions: permissionsHeader
          ? permissionsHeader.split(',').map(permission => permission.trim()).filter(Boolean)
          : [],
      }
      return next()
    }
  }

  if (req.user) {
    return next()
  }

  return next(new AppError(401, 'UNAUTHORIZED', 'Debés iniciar sesión.'))
}

function authorize(permission) {
  if (typeof permission !== 'string' || permission.trim() === '') {
    throw new TypeError('authorize requiere un permiso no vacío.')
  }

  return function authorizePermission(req, res, next) {
    if (!req.user) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Debés iniciar sesión.'))
    }

    if (!Array.isArray(req.user.permissions) || !req.user.permissions.includes(permission)) {
      return next(new AppError(403, 'FORBIDDEN', 'No tenés permiso para realizar esta acción.'))
    }

    return next()
  }
}

module.exports = { authenticate, authorize }
