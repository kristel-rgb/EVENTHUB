const { rateLimit } = require('express-rate-limit')

function createLimiter(options = {}) {
  return rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 3,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      return res.status(429).json({
        code: 'TOO_MANY_REQUESTS',
        message: 'Demasiadas solicitudes. Intentá más tarde.',
      })
    },
    ...options,
  })
}

const forgotPasswordLimiter = createLimiter()
const resendVerificationLimiter = createLimiter()

function createAccountLimiter() {
  return createLimiter({
    keyGenerator: req => {
      return req.user?._id
        ? `user:${req.user._id}`
        : `email:${req.body.email.trim().toLowerCase()}`
    },
  })
}

const forgotPasswordAccountLimiter = createAccountLimiter()
const resendVerificationAccountLimiter = createAccountLimiter()

module.exports = {
  forgotPasswordLimiter,
  resendVerificationLimiter,
  forgotPasswordAccountLimiter,
  resendVerificationAccountLimiter,
}