const express = require('express')
const controller = require('../controllers/profile.controller')
const { authenticate, authorize } = require('../middlewares/auth')
const { validateCompleteProfile } = require('../validators/auth.validators')

const router = express.Router()

router.post(
  '/complete-profile',
  authenticate,
  authorize('profile:update:own'),
  validateCompleteProfile,
  controller.completeProfile
)

module.exports = router