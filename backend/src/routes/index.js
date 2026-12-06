const express = require('express')
const healthRoutes = require('./health.routes')
const catalogueRoutes = require('./catalogue.routes')
const eventManagementRoutes = require('./event-management.routes')
const authRoutes = require('./auth.routes')

const router = express.Router()

router.use('/health', healthRoutes)
router.use('/auth', authRoutes)
router.use('/', catalogueRoutes)
router.use('/', eventManagementRoutes)

module.exports = router