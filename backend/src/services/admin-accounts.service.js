const User = require('../models/User')
const Session = require('../models/Session')
const AuditLog = require('../models/AuditLog')
const AppError = require('../utils/app-error')
const tokenService = require('./email-token.service')
const emailService = require('./email.service')
const { getUser } = require('./admin-users.service')

const {
  getAccountKind,
  getAccountRole,
  getPermissionOverrides,
} = require('./admin-permissions.service')

async function createAccount(data, actorId) {
  const existingEmail = await User.findOne({
    email: data.email.toLowerCase(),
  })

  const existingUsername = await User.findOne({
    username: data.username,
  }).collation({ locale: 'en', strength: 2 })

  const details = {}

  if (existingEmail) {
    details.email = 'El correo ya está registrado.'
  }

  if (existingUsername) {
    details.username = 'El nombre de usuario ya está registrado.'
  }

  if (existingEmail || existingUsername) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Revisá los datos enviados.',
      details
    )
  }

  const role = getAccountRole(data.kind)

  const user = await User.create({
    name: data.organizationName ||
      `${data.firstName} ${data.lastName1}`,
    firstName: data.firstName,
    lastName1: data.lastName1,
    lastName2: data.lastName2 || '',
    username: data.username,
    email: data.email,
    phone: data.phone || null,
    role,
    accountType: role === 'organizer' ? data.kind : null,
    organizationName: role === 'organizer'
      ? data.organizationName
      : null,
    emailVerified: false,
    permissionOverrides: data.permissions
      ? getPermissionOverrides(role, data.permissions)
      : { granted: [], revoked: [] },
  })

  await AuditLog.create({
    actor: actorId,
    action: 'CREATE_USER',
    resource: 'User',
    resourceId: user._id,
    changes: { kind: data.kind },
  })

  const token = await tokenService.createToken(user._id, 'invite')

  await emailService.sendInvitationEmail(user, token)

  const detail = await getUser(user._id)
  const { maskEmail } = require('../utils/admin-user-serializer')

  return {
    user: detail,
    invitationSentTo: maskEmail(user.email),
  }
}

async function updateAccount(id, data, actorId) {
  if (String(id) === String(actorId)) {
    throw new AppError(
      409,
      'CANNOT_CHANGE_SELF',
      'No podés modificar tu propia cuenta.'
    )
  }

  const user = await User.findById(id)

  if (!user) {
    throw new AppError(
      404,
      'USER_NOT_FOUND',
      'No se encontró el usuario.'
    )
  }

  const previousKind = getAccountKind(user)
  const previousStatus = user.status

  if (data.kind) {
    user.role = getAccountRole(data.kind)
    user.accountType = user.role === 'organizer'
      ? data.kind
      : null
  }

  if (data.organizationName !== undefined) {
    user.organizationName = data.organizationName
  }

  if (user.role !== 'organizer') {
    user.organizationName = null
  }

  user.name = user.organizationName ||
    `${user.firstName} ${user.lastName1}`.trim()

  if (data.status !== undefined) {
    user.status = data.status
  }

  const kindChanged = previousKind !== getAccountKind(user)

  if (data.permissions !== undefined) {
    user.permissionOverrides = getPermissionOverrides(
      user.role,
      data.permissions
    )
  } else if (kindChanged) {
    user.permissionOverrides = {
      granted: [],
      revoked: [],
    }
  }

  await user.save()

  let closedSessions = 0

  if (kindChanged ||
      (previousStatus !== 'disabled' && user.status === 'disabled')) {
    const result = await Session.updateMany(
      { user: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    )

    closedSessions = result.modifiedCount
  }

  await AuditLog.create({
    actor: actorId,
    action: 'UPDATE_USER',
    resource: 'User',
    resourceId: user._id,
    changes: data,
  })

  return {
    user: await getUser(user._id),
    closedSessions,
  }
}

module.exports = {
  createAccount,
  updateAccount,
}