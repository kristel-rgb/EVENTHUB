const express = require('express')
const healthRoutes = require('./health.routes')
const catalogueRoutes = require('./catalogue.routes')
const eventManagementRoutes = require('./event-management.routes')
const authRoutes = require('./auth.routes')
const profileRoutes = require('./profile.routes')
const adminRoutes = require('./admin.routes')
const internalJobsRoutes = require('./internal-jobs.routes')

const router = express.Router()

router.use('/health', healthRoutes)
router.use('/auth', authRoutes)
router.use('/me', profileRoutes)
router.use('/admin', adminRoutes)
router.use('/internal/jobs', internalJobsRoutes)
router.use('/', catalogueRoutes)
router.use('/', eventManagementRoutes)

module.exports = router
