const service = require('../services/admin-stats.service')
const AppError = require('../utils/app-error')

async function getStats(req, res, next) {
  try {
    const period = Number(req.query.period ?? 30)

    if (![7, 30, 90].includes(period)) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'El periodo debe ser de 7, 30 o 90 días.',
        { period: 'Periodo no válido.' }
      )
    }

    const result = await service.getStats(period)

    return res.status(200).json(result)
  } catch (error) {
    next(error)
  }
}

module.exports = {
  getStats,
}