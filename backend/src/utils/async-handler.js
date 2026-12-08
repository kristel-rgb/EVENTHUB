// Pasa los errores de las funciones async al manejador central de errores
function asyncHandler(handler) {
  return function handleAsync(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next)
  }
}

module.exports = asyncHandler
