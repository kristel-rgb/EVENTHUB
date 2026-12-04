const User = require('../src/models/User')

describe('modelo User mínimo', () => {
  test('aplica los valores predeterminados del contrato', () => {
    const user = new User({ name: 'Andrea Vargas', email: 'ANDREA@example.com' })

    expect(user.email).toBe('andrea@example.com')
    expect(user.role).toBe('attendee')
    expect(user.permissions).toEqual([])
  })

  test('requiere nombre y correo y valida los roles permitidos', () => {
    const user = new User({ role: 'superuser' })
    const validationError = user.validateSync()

    expect(validationError.errors.name).toBeDefined()
    expect(validationError.errors.email).toBeDefined()
    expect(validationError.errors.role).toBeDefined()
  })
})
