const User = require('../src/models/User')

describe('modelo User mínimo', () => {
  test('aplica los valores predeterminados del contrato', () => {
    const user = new User({
      name: 'Andrea Vargas',
      username: 'andrea.vargas',
      firstName: 'Andrea',
      lastName1: 'Vargas',
      email: 'ANDREA@example.com',
    })

    expect(user.email).toBe('andrea@example.com')
    expect(user.role).toBe('attendee')
    expect(user.permissions).toEqual([])
    expect(user.status).toBe('active')
    expect(user.permissionOverrides.granted).toEqual([])
    expect(user.permissionOverrides.revoked).toEqual([])
  })

  test('requiere nombre y correo y valida los roles permitidos', () => {
    const user = new User({ role: 'superuser' })
    const validationError = user.validateSync()

    expect(validationError.errors.name).toBeDefined()
    expect(validationError.errors.username).toBeDefined()
    expect(validationError.errors.firstName).toBeDefined()
    expect(validationError.errors.lastName1).toBeUndefined()
    expect(validationError.errors.email).toBeDefined()
    expect(validationError.errors.role).toBeDefined()
  })

  test('valida teléfono, identificación y mayoría de edad cuando se proporcionan', () => {
    const user = new User({
      name: 'Andrea Vargas',
      username: 'andrea.vargas',
      firstName: 'Andrea',
      lastName1: 'Vargas',
      email: 'andrea@example.com',
      phone: '888-1234',
      idType: 'cedula',
      idNumber: '12345',
      birthDate: '2015-01-01',
    })
    const validationError = user.validateSync()

    expect(validationError.errors.phone).toBeDefined()
    expect(validationError.errors.idNumber).toBeDefined()
    expect(validationError.errors.birthDate).toBeDefined()
  })

  test('declara índices únicos y de consulta requeridos', () => {
    const indexes = User.schema.indexes().map(([keys, options]) => ({ keys, options }))

    expect(indexes).toEqual(expect.arrayContaining([
      expect.objectContaining({ keys: { email: 1 }, options: expect.objectContaining({ unique: true }) }),
      expect.objectContaining({ keys: { username: 1 }, options: expect.objectContaining({ unique: true, sparse: true }) }),
      expect.objectContaining({ keys: { idNumber: 1 }, options: expect.objectContaining({ unique: true, sparse: true }) }),
      expect.objectContaining({ keys: { googleId: 1 }, options: expect.objectContaining({ unique: true, sparse: true }) }),
      expect.objectContaining({ keys: { role: 1, status: 1 } }),
    ]))
  })
})
