const { rateLimit } = require('express-rate-limit')

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: (req, res) => {
    return res.status(429).json({
      code: 'TOO_MANY_REQUESTS',
      message: 'Demasiados intentos. Intentá más tarde.',
      details: null,
    })
  },
})

module.exports = { authLimiter }