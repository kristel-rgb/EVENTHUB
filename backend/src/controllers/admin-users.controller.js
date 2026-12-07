const usersService = require('../services/admin-users.service')
const accountsService = require('../services/admin-accounts.service')

async function listUsers(req, res, next) {
  try {
    const result = await usersService.listUsers(req.query)
    return res.status(200).json(result)
  } catch (error) {
    next(error)
  }
}

async function getUser(req, res, next) {
  try {
    const result = await usersService.getUser(req.params.id)
    return res.status(200).json(result)
  } catch (error) {
    next(error)
  }
}

async function createAccount(req, res, next) {
  try {
    const result = await accountsService.createAccount(
      req.body,
      req.user._id
    )

    return res.status(201).json(result)
  } catch (error) {
    next(error)
  }
}

async function updateAccount(req, res, next) {
  try {
    const result = await accountsService.updateAccount(
      req.params.id,
      req.body,
      req.user._id
    )

    return res.status(200).json(result)
  } catch (error) {
    next(error)
  }
}

module.exports = {
  listUsers,
  getUser,
  createAccount,
  updateAccount,
}