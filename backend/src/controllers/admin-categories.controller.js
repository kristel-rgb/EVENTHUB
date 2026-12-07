const service = require('../services/admin-categories.service')

async function listCategories(req, res, next) {
  try {
    const result = await service.listCategories()
    return res.status(200).json(result)
  } catch (error) {
    next(error)
  }
}

async function createCategory(req, res, next) {
  try {
    const result = await service.createCategory(req.body)
    return res.status(201).json(result)
  } catch (error) {
    next(error)
  }
}

async function updateCategory(req, res, next) {
  try {
    const result = await service.updateCategory(
      req.params.id,
      req.body
    )

    return res.status(200).json(result)
  } catch (error) {
    next(error)
  }
}

async function deleteCategory(req, res, next) {
  try {
    await service.deleteCategory(req.params.id)
    return res.status(204).send()
  } catch (error) {
    next(error)
  }
}

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
}