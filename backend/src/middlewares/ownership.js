const AppError = require('../utils/app-error')

function validateOwner(req, ownerId) {
  if (!req.user) {
    throw new AppError(
      401,
      'UNAUTHORIZED',
      'Debés iniciar sesión.'
    )
  }

  if (String(req.user._id) !== String(ownerId)) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'No tenés permiso para acceder a este recurso.'
    )
  }
}

module.exports = { validateOwner }