const AppError = require('../utils/app-error')
const { authorize } = require('./auth')

/**
 * Panel del organizador: solo cuentas de organización (con su permiso) o el Super Admin
 * (con el permiso de administración equivalente). Igual que en la gestión de eventos.
 */
function organizerAccess(organizerPermission, adminPermission) {
  return function checkOrganizerAccess(req, res, next) {
    if (req.user.role !== 'organizer' && req.user.role !== 'admin') {
      return next(new AppError(403, 'FORBIDDEN', 'No tenés permiso para realizar esta acción.'))
    }
    return authorize(req.user.role === 'admin' ? adminPermission : organizerPermission)(req, res, next)
  }
}

module.exports = { organizerAccess }
