const express = require('express')
const controller = require('../controllers/auth.controller')
const { authenticate } = require('../middlewares/auth')
const {
  validateRegister,
  validateLogin,
} = require('../validators/auth.validators')

const router = express.Router()

router.post('/register', validateRegister, controller.register)
router.post('/login', validateLogin, controller.login)
router.post('/refresh', controller.refresh)
router.post('/logout', controller.logout)
router.get('/me', authenticate, controller.getMe)

module.exports = router