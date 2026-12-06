const { body, param } = require('express-validator')
const { validateRequest } = require('./auth.validators')

const validateCategoryName = [
  body('name')
    .isString().bail().trim()
    .customSanitizer(value => value.replace(/\s+/g, ' '))
    .isLength({ min: 3, max: 40 })
    .withMessage('El nombre debe tener entre 3 y 40 caracteres.'),

  validateRequest,
]

const validateCategoryId = [
  param('id')
    .isMongoId()
    .withMessage('El identificador no es válido.'),

  validateRequest,
]

module.exports = {
  validateCategoryName,
  validateCategoryId,
}