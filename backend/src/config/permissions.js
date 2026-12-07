const attendeePermissions = [
  'profile:read:own',
  'profile:update:own',
  'reservations:create',
  'reservations:read:own',
  'reservations:cancel:own',
  'tickets:read:own',
  'reviews:create',
  'reviews:update:own',
]

const organizerPermissions = [
  'profile:read:own',
  'profile:update:own',
  'events:create',
  'events:read:own',
  'events:update:own',
  'files:upload',
  'reservations:read:own-events',
  'tickets:validate:own-events',
  'stats:read:own',
]

const adminOnlyPermissions = [
  'users:read',
  'users:update',
  'categories:manage',
  'events:manage',
  'reservations:read:all',
  'reviews:moderate',
  'stats:read:all',
]

const rolePermissions = {
  attendee: attendeePermissions,
  organizer: organizerPermissions,
  admin: [...new Set([
    ...attendeePermissions,
    ...organizerPermissions,
    ...adminOnlyPermissions,
  ])],
}

function getEffectivePermissions(user) {
  const defaults = rolePermissions[user.role] || []
  const granted = user.permissionOverrides?.granted || []
  const revoked = user.permissionOverrides?.revoked || []

  return [...new Set([...defaults, ...granted])]
    .filter(permission => !revoked.includes(permission))
    .filter(permission => rolePermissions.admin.includes(permission))
    .filter(permission =>
      user.role === 'admin' ||
      !adminOnlyPermissions.includes(permission)
    )
}

module.exports = {
  rolePermissions,
  adminOnlyPermissions,
  getEffectivePermissions,
}