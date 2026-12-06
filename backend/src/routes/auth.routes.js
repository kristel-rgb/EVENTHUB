const express = require('express')
const controller = require('../controllers/auth.controller')
const googleController = require('../controllers/google-auth.controller')
const emailController = require('../controllers/email-auth.controller')
const { authenticate } = require('../middlewares/auth')
const { authLimiter } = require('../middlewares/auth-rate-limit')
const {
  validateRegister,
  validateLogin,
} = require('../validators/auth.validators')

const {
  validateForgotPassword,
  validateToken,
  validateResetPassword,
} = require('../validators/email-auth.validators')

const {
  forgotPasswordLimiter,
  resendVerificationLimiter,
  forgotPasswordAccountLimiter,
  resendVerificationAccountLimiter,
} = require('../middlewares/email-rate-limit')

function authenticateIfProvided(req, res, next) {
  if (req.get('Authorization')) {
    return authenticate(req, res, next)
  }

  next()
}

function validateResendVerification(req, res, next) {
  if (req.user) {
    return next()
  }

  express.Router()
    .use(...validateForgotPassword)
    .handle(req, res, next)
}

const router = express.Router()

router.post('/register', validateRegister, controller.register)
router.post('/login', authLimiter, validateLogin, controller.login)
router.post('/refresh', controller.refresh)
router.post('/logout', controller.logout)
router.get('/me', authenticate, controller.getMe)

router.get('/google', googleController.startGoogle)
router.get('/google/callback', googleController.callback)
router.post('/google/exchange', googleController.exchange)

router.post(
  '/forgot-password',
  forgotPasswordLimiter,
  validateForgotPassword,
  forgotPasswordAccountLimiter,
  emailController.forgotPassword
)

router.get(
  '/reset-password/check',
  emailController.checkResetToken
)

router.post(
  '/reset-password',
  validateResetPassword,
  emailController.resetPassword
)

router.post(
  '/verify-email',
  validateToken,
  emailController.verifyEmail
)

router.post(
  '/resend-verification',
  resendVerificationLimiter,
  authenticateIfProvided,
  validateResendVerification,
  resendVerificationAccountLimiter,
  emailController.resendVerification
)

module.exports = router