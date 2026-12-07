const { createSeedUsers } = require('../scripts/seed')

describe('usuarios del seed', () => {
  test('cada cuenta recibe hash de contraseña y las cuentas demo comparten uno', () => {
    const adminHash = 'admin-password-hash'
    const demoPasswordHash = 'shared-demo-password-hash'
    const users = createSeedUsers({
      adminUsername: 'admin',
      adminEmail: 'admin@example.com',
      adminHash,
      demoPasswordHash,
    })

    expect(users).toHaveLength(18)
    expect(users.every(user => user.passwordHash.length > 0)).toBe(true)
    expect(users[0].passwordHash).toBe(adminHash)
    expect(users.slice(1).every(user => user.passwordHash === demoPasswordHash)).toBe(true)
    expect(users.filter(user => user.role === 'organizer')).toHaveLength(5)
    expect(users.filter(user => user.role === 'attendee')).toHaveLength(12)
  })
})
