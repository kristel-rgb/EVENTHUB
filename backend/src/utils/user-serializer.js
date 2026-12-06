const { getEffectivePermissions } = require('../config/permissions')

function serializeUser(user) {
  return {
    _id: String(user._id),
    username: user.username,
    firstName: user.firstName,
    lastName1: user.lastName1,
    lastName2: user.lastName2 || '',
    name: user.name,
    organizationName: user.organizationName || null,
    email: user.email,
    phone: user.phone || null,
    idType: user.idType || null,
    idNumber: user.idNumber || null,
    birthDate: user.birthDate || null,
    address: user.address || null,
    role: user.role,
    permissions: getEffectivePermissions(user),
    status: user.status,
    emailVerified: user.emailVerified,
    profileComplete: Boolean(
      user.idType &&
      user.idNumber &&
      user.phone &&
      user.birthDate &&
      user.address?.province &&
      user.address?.canton
    ),
    hasPassword: Boolean(user.passwordHash),
    lastLoginAt: user.lastLoginAt || null,
    createdAt: user.createdAt,
  }
}

module.exports = { serializeUser }