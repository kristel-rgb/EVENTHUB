const cors = require('cors')
const env = require('./env')
const AppError = require('../utils/app-error')

const corsOptions = {
  credentials: true,
  origin(origin, callback) {
    if (!origin || env.corsOrigins.includes(origin)) {
      return callback(null, true)
    }

    return callback(new AppError(
      403,
      'FORBIDDEN',
      'El origen de la solicitud no está permitido.',
    ))
  },
}

module.exports = cors(corsOptions)
