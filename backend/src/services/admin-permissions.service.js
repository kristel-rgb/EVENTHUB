const {
  rolePermissions,
  adminOnlyPermissions,
} = require('../config/permissions')

function getAccountKind(user) {
  if (user.role === 'organizer') {
    return user.accountType || 'organization'
  }

  return user.role
}

function getAccountRole(kind) {
  if (kind === 'organization' || kind === 'venue') {
    return 'organizer'
  }

  return kind
}

function getPermissionOverrides(role, permissions) {
  const defaults = rolePermissions[role] || []

  const selected = [...new Set(permissions)].filter(permission => {
    return rolePermissions.admin.includes(permission) &&
      (role === 'admin' || !adminOnlyPermissions.includes(permission))
  })

  return {
    granted: selected.filter(permission => !defaults.includes(permission)),
    revoked: defaults.filter(permission => !selected.includes(permission)),
  }
}

function getPermissionsCatalog() {
  const labels = {
    profile: 'Perfil',
    reservations: 'Reservaciones',
    tickets: 'Entradas',
    reviews: 'Reseñas',
    events: 'Eventos',
    files: 'Archivos',
    stats: 'Estadísticas',
    users: 'Usuarios',
    categories: 'Categorías',
  }

  const groups = Object.keys(labels).map(key => ({
    key,
    label: labels[key],
    permissions: rolePermissions.admin
      .filter(permission => permission.startsWith(`${key}:`))
      .map(permission => ({
        key: permission,
        label: permission,
      })),
  }))

  return {
    groups,
    adminOnly: adminOnlyPermissions,
    defaults: {
      attendee: rolePermissions.attendee,
      organization: rolePermissions.organizer,
      venue: rolePermissions.organizer,
      admin: rolePermissions.admin,
    },
  }
}

module.exports = {
  getAccountKind,
  getAccountRole,
  getPermissionOverrides,
  getPermissionsCatalog,
}