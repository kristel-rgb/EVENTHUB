const User = require('../models/User')
const Session = require('../models/Session')

function findUserByIdentifier(identifier) {
  const value = identifier.trim()

  return User.findOne({
    $or: [
      { email: value.toLowerCase() },
      { username: value },
    ],
  })
    .collation({ locale: 'en', strength: 2 })
    .select('+passwordHash')
}

function findUserById(id) {
  return User.findById(id).select('+passwordHash')
}

function createUser(data) {
  return User.create(data)
}

function createSession(data) {
  return Session.create(data)
}

function findSessionByToken(hash) {
  return Session.findOne({
    refreshTokenHash: hash,
  })
}

function findSessionById(id) {
  return Session.findById(id)
}

function revokeSession(id) {
  return Session.findOneAndUpdate(
    { _id: id, revokedAt: null },
    { $set: { revokedAt: new Date() } },
    { new: true }
  )
}

function revokeFamily(familyId) {
  return Session.updateMany(
    { familyId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  )
}

function revokeUserSessions(userId) {
  return Session.updateMany(
    { user: userId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  )
}

async function markTokenReuse(sessionId, familyId) {
  await Session.updateOne(
    { _id: sessionId },
    { $set: { reuseDetectedAt: new Date() } }
  )

  return revokeFamily(familyId)
}

module.exports = {
  findUserByIdentifier,
  findUserById,
  createUser,
  createSession,
  findSessionByToken,
  findSessionById,
  revokeSession,
  revokeFamily,
  revokeUserSessions,
  markTokenReuse,
}