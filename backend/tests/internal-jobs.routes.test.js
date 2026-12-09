jest.mock('../../cloud/correos', () => ({ correoRecordatorio: jest.fn() }))

const { createServer } = require('node:http')
const app = require('../src/app')
const Event = require('../src/models/Event')

const EventReminder = require('../src/models/EventReminder')
const Reservation = require('../src/models/Reservation')
const User = require('../src/models/User')
const { correoRecordatorio } = require('../../cloud/correos')

const originalEnv = process.env
let server
let baseUrl

beforeAll(async () => {
  server = createServer(app)
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

beforeEach(() => {
  process.env = { ...originalEnv, BACKEND_URL: baseUrl, JOB_SECRET: 'test-job-secret' }
})

afterEach(() => {
  process.env = originalEnv
  jest.restoreAllMocks()
  jest.resetAllMocks()
})

afterAll(async () => {
  if (server) await new Promise(resolve => server.close(resolve))
})

test('rechaza una petición si falta el secreto o no coincide', async () => {
  const update = jest.spyOn(Event, 'updateMany')

  for (const headers of [{}, { 'x-job-secret': 'otro' }]) {
    const response = await fetch(`${baseUrl}/api/v1/internal/jobs/run`, { method: 'POST', headers })
    expect(response.status).toBe(401)
  }

  delete process.env.JOB_SECRET
  const response = await fetch(`${baseUrl}/api/v1/internal/jobs/run`, {
    method: 'POST',
    headers: { 'x-job-secret': 'test-job-secret' },
  })
  expect(response.status).toBe(401)
  expect(update).not.toHaveBeenCalled()
})

test('limita la actualización a eventos publicados cuya fecha ya pasó', async () => {
  const update = jest.spyOn(Event, 'updateMany').mockResolvedValue({ modifiedCount: 2 })
  jest.spyOn(Event, 'find').mockReturnValue(cursor([]))

  const response = await fetch(`${baseUrl}/api/v1/internal/jobs/run`, {
    method: 'POST',
    headers: { 'x-job-secret': process.env.JOB_SECRET },
  })

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ finishedEvents: 2, reminders: { sent: 0, failed: 0 } })
  expect(update).toHaveBeenCalledWith({
    status: 'published',
    $or: [
      { endDate: { $lte: expect.any(Date) } },
      { endDate: null, date: { $lte: expect.any(Date) } },
    ],
  }, { $set: { status: 'finished' } })
})


function cursor(rows) {
  return { select: () => ({ lean: () => ({ cursor: () => rows }) }) }
}

test('reintenta un fallo y evita repetir un recordatorio para un asistente', async () => {
  const date = new Date(Date.now() + 60_000)
  const user = { _id: 'user-1', name: 'Ana', email: 'ana@example.com' }
  jest.spyOn(Event, 'updateMany').mockResolvedValue({ modifiedCount: 0 })
  const upcoming = jest.spyOn(Event, 'find').mockReturnValue(cursor([
    { _id: 'event-1', date, name: 'Concierto', location: 'San Carlos' },
  ]))
  const eligible = jest.spyOn(Reservation, 'distinct').mockResolvedValue([user._id])
  jest.spyOn(User, 'find').mockReturnValue(cursor([user]))

  const claims = new Set()
  jest.spyOn(EventReminder, 'create').mockImplementation(async ({ _id }) => {
    if (claims.has(_id)) throw Object.assign(new Error('duplicate'), { code: 11000 })
    claims.add(_id)
  })
  jest.spyOn(EventReminder, 'deleteOne').mockImplementation(async ({ _id }) => claims.delete(_id))
  jest.spyOn(EventReminder, 'updateOne').mockResolvedValue({ modifiedCount: 1 })
  jest.spyOn(console, 'error').mockImplementation(() => {})
  correoRecordatorio.mockRejectedValueOnce(new Error('SES rechazó el envío')).mockResolvedValue(undefined)

  const run = async () => {
    const response = await fetch(`${baseUrl}/api/v1/internal/jobs/run`, {
      method: 'POST',
      headers: { 'x-job-secret': process.env.JOB_SECRET },
    })
    expect(response.status).toBe(200)
    return (await response.json()).reminders
  }

  expect(await run()).toEqual({ sent: 0, failed: 1 })
  const results = await Promise.all([run(), run()])
  expect(results).toEqual(expect.arrayContaining([{ sent: 1, failed: 0 }, { sent: 0, failed: 0 }]))
  expect(await run()).toEqual({ sent: 0, failed: 0 })
  expect(correoRecordatorio).toHaveBeenCalledTimes(2)
  expect(correoRecordatorio).toHaveBeenLastCalledWith(user.email, user.name, {
    name: 'Concierto', date: expect.any(String), location: 'San Carlos',
  })
  expect(upcoming).toHaveBeenCalledWith({
    status: 'published', date: { $gt: expect.any(Date), $lte: expect.any(Date) },
  })
  expect(eligible).toHaveBeenCalledWith('user', {
    event: 'event-1', status: 'confirmed', paymentStatus: { $in: ['paid', 'free'] },
  })
})
