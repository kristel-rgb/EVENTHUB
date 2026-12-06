const express = require('express')
const controller = require('../controllers/admin-users.controller')
const categoriesController = require('../controllers/admin-categories.controller')
const reviewsController = require('../controllers/admin-reviews.controller')
const statsController = require('../controllers/admin-stats.controller')

const { listOrganizers } = require('../services/admin-organizers.service')
const { getPermissionsCatalog } = require('../services/admin-permissions.service')

const {
  authenticate,
  authorize,
  authorizeRole,
} = require('../middlewares/auth')

const {
  validateUserId,
  validateListUsers,
  validateCreateAccount,
  validateUpdateAccount,
} = require('../validators/admin-users.validators')

const {
  validateCategoryName,
  validateCategoryId,
} = require('../validators/admin-categories.validators')

const {
  validateListReviews,
  validateUpdateReview,
} = require('../validators/admin-reviews.validators')

const router = express.Router()

router.use(authenticate)
router.use(authorizeRole('admin'))

router.get(
  '/permissions',
  authorize('users:read'),
  (req, res) => {
    return res.status(200).json(getPermissionsCatalog())
  }
)

router.get(
  '/users',
  authorize('users:read'),
  validateListUsers,
  controller.listUsers
)

router.get(
  '/users/:id',
  authorize('users:read'),
  validateUserId,
  controller.getUser
)

router.post(
  '/users',
  authorize('users:update'),
  validateCreateAccount,
  controller.createAccount
)

router.patch(
  '/users/:id',
  authorize('users:update'),
  validateUpdateAccount,
  controller.updateAccount
)

router.get(
  '/categories',
  authorize('categories:manage'),
  categoriesController.listCategories
)

router.post(
  '/categories',
  authorize('categories:manage'),
  validateCategoryName,
  categoriesController.createCategory
)

router.patch(
  '/categories/:id',
  authorize('categories:manage'),
  validateCategoryId,
  validateCategoryName,
  categoriesController.updateCategory
)

router.delete(
  '/categories/:id',
  authorize('categories:manage'),
  validateCategoryId,
  categoriesController.deleteCategory
)

router.get(
  '/reviews',
  authorize('reviews:moderate'),
  validateListReviews,
  reviewsController.listReviews
)

router.patch(
  '/reviews/:id',
  authorize('reviews:moderate'),
  validateUpdateReview,
  reviewsController.updateReview
)

router.get(
  '/stats',
  authorize('stats:read:all'),
  statsController.getStats
)

router.get(
  '/organizers',
  async (req, res, next) => {
    try {
      const result = await listOrganizers()
      return res.status(200).json(result)
    } catch (error) {
      next(error)
    }
  }
)

module.exports = router