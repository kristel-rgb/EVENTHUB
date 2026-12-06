const {
  rolePermissions,
  getEffectivePermissions,
} = require('../config/permissions')

const {
  getAccountKind,
} = require('../services/admin-permissions.service')

function maskEmail(email) {
  const [name, domain] = email.split('@')

  return `${name[0]}••••${name.slice(-1)}@${domain}`
}

function getAccountStatus(user) {
  if (user.status === 'disabled') {
    return 'disabled'
  }

  if (!user.passwordHash && !user.googleId && !user.emailVerified) {
    return 'invited'
  }

  return 'active'
}

function serializeAccountRow(user) {
  return {
    _id: String(user._id),
    name: user.name,
    username: user.username,
    email: maskEmail(user.email),
    role: user.role,
    kind: getAccountKind(user),
    organizationName: user.organizationName || null,
    status: getAccountStatus(user),
    emailVerified: user.emailVerified,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt || null,
  }
}

function serializeAccountDetail(user, stats) {
  return {
    ...serializeAccountRow(user),
    email: user.email,
    firstName: user.firstName,
    lastName1: user.lastName1,
    lastName2: user.lastName2 || '',
    phone: user.phone || null,
    rolePermissions: rolePermissions[user.role] || [],
    permissions: getEffectivePermissions(user),
    permissionOverrides: {
      granted: user.permissionOverrides?.granted || [],
      revoked: user.permissionOverrides?.revoked || [],
    },
    stats,
  }
}

module.exports = {
  maskEmail,
  getAccountStatus,
  serializeAccountRow,
  serializeAccountDetail,
}