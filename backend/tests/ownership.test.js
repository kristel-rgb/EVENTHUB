const { validateOwner } = require('../src/middlewares/ownership')

describe('Ownership validation', () => {
  test('Allows the resource owner', () => {
    const req = {
      user: { _id: '123' },
    }

    expect(() => validateOwner(req, '123')).not.toThrow()
  })

  test('Rejects a different user', () => {
    const req = {
      user: { _id: '123' },
    }

    expect(() => validateOwner(req, '456')).toThrow()
  })

  test('Rejects unauthenticated users', () => {
    const req = {}

    expect(() => validateOwner(req, '123')).toThrow()
  })
})