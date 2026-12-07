const express = require('express')
const controller = require('../controllers/profile.controller')
const { authenticate, authorize } = require('../middlewares/auth')
const { validateCompleteProfile } = require('../validators/auth.validators')
const {
  validateUpdateProfile,
  validateChangePassword,
} = require('../validators/profile.validators')

const router = express.Router()

router.post(
  '/complete-profile',
  authenticate,
  authorize('profile:update:own'),
  validateCompleteProfile,
  controller.completeProfile
)

router.patch(
  '/',
  authenticate,
  authorize('profile:update:own'),
  validateUpdateProfile,
  controller.updateProfile
)

router.post(
  '/password',
  authenticate,
  authorize('profile:update:own'),
  validateChangePassword,
  controller.changePassword
)

module.exports = router