const { createHash, timingSafeEqual } = require('node:crypto')
const express = require('express')
const Event = require('../models/Event')
const { sendUpcomingEventReminders } = require('../services/event-reminders.service')
const AppError = require('../utils/app-error')

const router = express.Router()
const digest = value => createHash('sha256').update(value).digest()

router.post('/run', async (req, res, next) => {
  const expected = process.env.JOB_SECRET
  const supplied = req.get('x-job-secret')

  if (!expected || !supplied || !timingSafeEqual(digest(expected), digest(supplied))) {
    return next(new AppError(401, 'JOB_UNAUTHORIZED', 'Credencial de tarea no válida.'))
  }

  try {
    const now = new Date()
    const result = await Event.updateMany({
      status: 'published',
      $or: [
        { endDate: { $lte: now } },
        { endDate: null, date: { $lte: now } },
      ],
    }, { $set: { status: 'finished' } })

    const reminders = await sendUpcomingEventReminders(now)
    res.json({ finishedEvents: result.modifiedCount, reminders })
  } catch (error) {
    next(error)
  }
})

module.exports = router
