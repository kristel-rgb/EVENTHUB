const { body } = require('express-validator')
const { validateRequest } = require('./auth.validators')

const provinces = [
  'San José',
  'Alajuela',
  'Cartago',
  'Heredia',
  'Guanacaste',
  'Puntarenas',
  'Limón',
]

function isAdult(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false

  const birth = new Date(`${value}T00:00:00Z`)

  if (Number.isNaN(birth.getTime())) return false
  if (birth.toISOString().slice(0, 10) !== value) return false

  const today = new Date()
  const limit = new Date(today)

  limit.setFullYear(today.getFullYear() - 18)

  return birth <= limit
}

const validateUpdateProfile = [
  body('firstName')
    .isString().bail().trim().isLength({ min: 2 })
    .withMessage('El nombre debe tener al menos 2 caracteres.'),

  body('lastName1')
    .isString().bail().trim().isLength({ min: 2 })
    .withMessage('El apellido debe tener al menos 2 caracteres.'),

  body('lastName2')
    .optional().isString().trim(),

  body('phone')
    .isString().bail().matches(/^[2-8]\d{7}$/)
    .withMessage('El teléfono no es válido.'),

  body('birthDate')
    .isString().bail().custom(isAdult)
    .withMessage('Debés ser mayor de 18 años.'),

  body('address.province')
    .isIn(provinces)
    .withMessage('La provincia no es válida.'),

  body('address.canton')
    .isString().bail().trim().isLength({ min: 2 })
    .withMessage('El cantón no es válido.'),

  body('address.line')
    .optional().isString().trim(),

  body('organizationName')
    .optional().isString().bail().trim().isLength({ min: 2 })
    .withMessage('El nombre de la organización no es válido.'),

  validateRequest,
]

const validateChangePassword = [
  body('currentPassword')
    .isString().bail().notEmpty()
    .withMessage('Ingresá tu contraseña actual.'),

  body('newPassword')
    .isString().bail()
    .isLength({ min: 8 })
    .withMessage('La contraseña debe tener al menos 8 caracteres.')
    .custom(value => Buffer.byteLength(value, 'utf8') <= 72)
    .withMessage('La contraseña es demasiado larga.')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Debe incluir mayúsculas, minúsculas y números.')
    .custom((value, { req }) => value !== req.body.currentPassword)
    .withMessage('La nueva contraseña debe ser diferente.'),

  validateRequest,
]

module.exports = {
  validateUpdateProfile,
  validateChangePassword,
}