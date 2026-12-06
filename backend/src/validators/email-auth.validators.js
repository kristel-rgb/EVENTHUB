const { body } = require('express-validator')
const { validateRequest } = require('./auth.validators')

const validateForgotPassword = [
  body('email')
    .isString().bail().trim().isEmail()
    .withMessage('El correo electrónico no es válido.')
    .customSanitizer(value => value.toLowerCase()),

  validateRequest,
]

const validateToken = [
  body('token')
    .isString().bail()
    .matches(/^[a-f0-9]{64}$/)
    .withMessage('El token no es válido.'),

  validateRequest,
]

const validateResetPassword = [
  body('token')
    .isString().bail()
    .matches(/^[a-f0-9]{64}$/)
    .withMessage('El token no es válido.'),

  body('password')
    .isString().bail()
    .isLength({ min: 8 })
    .withMessage('La contraseña debe tener al menos 8 caracteres.')
    .matches(/[A-Z]/)
    .withMessage('Debe contener una letra mayúscula.')
    .matches(/[a-z]/)
    .withMessage('Debe contener una letra minúscula.')
    .matches(/[0-9]/)
    .withMessage('Debe contener un número.')
    .custom(value => Buffer.byteLength(value, 'utf8') <= 72)
    .withMessage('La contraseña es demasiado larga.'),

  validateRequest,
]

module.exports = {
  validateForgotPassword,
  validateToken,
  validateResetPassword,
}