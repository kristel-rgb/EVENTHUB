function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error)
  }

  let statusCode = Number.isInteger(error.statusCode) ? error.statusCode : error.status
  let code = error.code
  let message = error.message
  let details = error.details === undefined ? null : error.details

  if (error.type === 'entity.parse.failed') {
    statusCode = 400
    code = 'INVALID_JSON'
    message = 'El cuerpo de la solicitud no contiene JSON válido.'
    details = null
  } else if (error.name === 'ValidationError') {
    statusCode = 400
    code = 'VALIDATION_ERROR'
    message = 'Revisá los datos enviados.'
    details = Object.fromEntries(
      Object.entries(error.errors).map(([field, issue]) => [field, issue.message]),
    )
  } else if (error.code === 11000) {
    statusCode = 400
    code = 'VALIDATION_ERROR'
    message = 'Ya existe un registro con uno de los valores enviados.'
    details = Object.fromEntries(
      Object.keys(error.keyPattern || {}).map(field => [field, 'Ya está en uso.']),
    )
  } else if (error.name === 'CastError' && error.kind === 'ObjectId') {
    statusCode = 400
    code = 'INVALID_ID'
    message = 'El identificador no es válido.'
    details = null
  }

  if (!Number.isInteger(statusCode) || statusCode < 400 || statusCode > 599) {
    statusCode = 500
  }

  if (statusCode >= 500) {
    console.error(error)
    code = 'INTERNAL_ERROR'
    message = 'Ocurrió un error interno. Intentá de nuevo más tarde.'
    details = null
  } else {
    code = typeof code === 'string' && code ? code : 'REQUEST_ERROR'
    message = typeof message === 'string' && message
      ? message
      : 'No se pudo completar la solicitud.'
  }

  return res.status(statusCode).json({ code, message, details })
}

module.exports = errorHandler
