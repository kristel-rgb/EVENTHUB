const { body, param, query } = require('express-validator')
const { validateRequest } = require('./auth.validators')

const validateListReviews = [
  query('status').optional()
    .isIn(['flagged', 'visible', 'hidden']),

  query('q').optional().isString().trim(),

  query('page').optional()
    .isInt({ min: 1 }).toInt(),

  query('limit').optional()
    .isInt({ min: 1, max: 50 }).toInt(),

  validateRequest,
]

const validateUpdateReview = [
  param('id').isMongoId()
    .withMessage('El identificador no es válido.'),

  body('hidden')
    .custom(value => typeof value === 'boolean')
    .withMessage('El estado debe ser verdadero o falso.'),

  body('reason')
    .if(body('hidden').custom(value => value === true))
    .isString().bail().trim()
    .isLength({ min: 3, max: 200 })
    .withMessage('El motivo debe tener entre 3 y 200 caracteres.'),

  validateRequest,
]

module.exports = {
  validateListReviews,
  validateUpdateReview,
}