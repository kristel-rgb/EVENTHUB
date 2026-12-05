const express = require('express')
const healthRoutes = require('./health.routes')
const catalogueRoutes = require('./catalogue.routes')

const router = express.Router()

router.use('/health', healthRoutes)
router.use('/', catalogueRoutes)

module.exports = router
