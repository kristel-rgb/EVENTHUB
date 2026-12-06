const { getEffectivePermissions } = require('../src/config/permissions')

describe('User permissions', () => {
  test('Attendee can create reservations', () => {
    const permissions = getEffectivePermissions({ role: 'attendee' })

    expect(permissions).toContain('reservations:create')
    expect(permissions).not.toContain('users:update')
  })

  test('Organizer can create events', () => {
    const permissions = getEffectivePermissions({ role: 'organizer' })

    expect(permissions).toContain('events:create')
    expect(permissions).not.toContain('users:update')
  })

  test('Administrator can manage users and categories', () => {
    const permissions = getEffectivePermissions({ role: 'admin' })

    expect(permissions).toContain('users:update')
    expect(permissions).toContain('categories:manage')
  })

  test('Revoked permissions are removed', () => {
    const permissions = getEffectivePermissions({
      role: 'organizer',
      permissionOverrides: {
        granted: [],
        revoked: ['events:create'],
      },
    })

    expect(permissions).not.toContain('events:create')
  })

  test('Non-admin users cannot receive administrative permissions', () => {
    const permissions = getEffectivePermissions({
      role: 'attendee',
      permissionOverrides: {
        granted: ['users:update'],
        revoked: [],
      },
    })

    expect(permissions).not.toContain('users:update')
  })
})