const { body, param, query } = require('express-validator')
const { validateRequest } = require('./auth.validators')

const accountKinds = [
  'attendee',
  'organization',
  'venue',
  'admin',
]

const validateUserId = [
  param('id').isMongoId()
    .withMessage('El identificador no es válido.'),

  validateRequest,
]

const validateListUsers = [
  query('q').optional().isString().trim(),
  query('kind').optional({ values: 'falsy' }).isIn(accountKinds),
  query('status').optional({ values: 'falsy' })
    .isIn(['active', 'disabled', 'invited']),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 }).toInt(),

  validateRequest,
]

const validateCreateAccount = [
  body('kind').isIn(accountKinds),

  body('firstName').isString().bail().trim().notEmpty(),
  body('lastName1').isString().bail().trim().notEmpty(),
  body('lastName2').optional().isString().trim(),

  body('username').isString().bail().trim()
    .matches(/^[a-zA-Z0-9._]{4,20}$/),

  body('email').isString().bail().trim().isEmail()
    .customSanitizer(value => value.toLowerCase()),

  body('organizationName')
    .if(body('kind').isIn(['organization', 'venue']))
    .isString().bail().trim().notEmpty(),

  body('phone').optional({ values: 'falsy' })
    .matches(/^\d{8}$/),

  body('permissions').optional().isArray(),
  body('permissions.*').isString(),

  validateRequest,
]

const validateUpdateAccount = [
  param('id').isMongoId(),

  body('kind').optional().isIn(accountKinds),
  body('organizationName').optional({ nullable: true })
    .isString().trim(),

  body('status').optional().isIn(['active', 'disabled']),
  body('permissions').optional().isArray(),
  body('permissions.*').isString(),

  validateRequest,
]

module.exports = {
  validateUserId,
  validateListUsers,
  validateCreateAccount,
  validateUpdateAccount,
}