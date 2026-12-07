const { createServer } = require('node:http')
const app = require('../src/app')
const Event = require('../src/models/Event')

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

  const response = await fetch(`${baseUrl}/api/v1/internal/jobs/run`, {
    method: 'POST',
    headers: { 'x-job-secret': process.env.JOB_SECRET },
  })

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ finishedEvents: 2 })
  expect(update).toHaveBeenCalledWith({
    status: 'published',
    $or: [
      { endDate: { $lte: expect.any(Date) } },
      { endDate: null, date: { $lte: expect.any(Date) } },
    ],
  }, { $set: { status: 'finished' } })
})
