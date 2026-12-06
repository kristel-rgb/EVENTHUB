const { body, validationResult } = require('express-validator')
const AppError = require('../utils/app-error')

function validateRequest(req, res, next) {
  const errors = validationResult(req)

  if (!errors.isEmpty()) {
    const details = {}

    for (const error of errors.array()) {
      details[error.path] = error.msg
    }

    return next(new AppError(
      400,
      'VALIDATION_ERROR',
      'Revisá los datos enviados.',
      details
    ))
  }

  next()
}

const profileFields = [
  body('firstName')
    .isString().bail().trim().notEmpty()
    .withMessage('El nombre es obligatorio.'),

  body('lastName1')
    .isString().bail().trim().notEmpty()
    .withMessage('El primer apellido es obligatorio.'),

  body('lastName2')
    .optional().isString().trim(),

  body('username')
    .isString().bail().trim()
    .matches(/^[a-zA-Z0-9._]{4,20}$/)
    .withMessage('El nombre de usuario no es válido.'),

  body('phone')
    .isString().bail()
    .matches(/^\d{8}$/)
    .withMessage('El teléfono debe tener 8 dígitos.'),

  body('idType')
    .isIn(['cedula', 'dimex', 'pasaporte'])
    .withMessage('El tipo de identificación no es válido.'),

  body('idNumber')
    .isString().bail().trim().notEmpty()
    .withMessage('La identificación es obligatoria.'),

  body('birthDate')
    .isString().bail()
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage('La fecha de nacimiento no es válida.'),

  body('province')
    .isIn([
      'San José', 'Alajuela', 'Cartago', 'Heredia',
      'Guanacaste', 'Puntarenas', 'Limón',
    ])
    .withMessage('La provincia no es válida.'),

  body('canton')
    .isString().bail().trim().notEmpty()
    .withMessage('El cantón es obligatorio.'),

  body('addressLine')
    .optional().isString().trim(),

  body('acceptTerms')
    .custom(value => value === true)
    .withMessage('Debés aceptar los términos y condiciones.'),

]

const validateCompleteProfile = [
  ...profileFields,
  validateRequest,
]

const validateRegister = [
  ...profileFields,

  body('email')
    .isString().bail().trim().isEmail()
    .withMessage('El correo electrónico no es válido.')
    .customSanitizer(value => value.toLowerCase()),

  body('password')
    .isString().bail()
    .isLength({ min: 8 })
    .withMessage('La contraseña debe tener al menos 8 caracteres.')
    .custom(value => Buffer.byteLength(value, 'utf8') <= 72)
    .withMessage('La contraseña es demasiado larga.'),

  validateRequest,
]

const validateLogin = [
  body('identifier')
    .isString().bail().trim().notEmpty()
    .withMessage('Ingresá tu correo o nombre de usuario.'),

  body('password')
    .isString().bail().notEmpty()
    .withMessage('Ingresá tu contraseña.'),

  validateRequest,
]

module.exports = {
  validateRequest,
  validateRegister,
  validateLogin,
  validateCompleteProfile,
}