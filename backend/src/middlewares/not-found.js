const AppError = require('../utils/app-error')

function notFound(req, res, next) {
  next(new AppError(404, 'NOT_FOUND', 'No se encontró la ruta solicitada.'))
}

module.exports = notFound
