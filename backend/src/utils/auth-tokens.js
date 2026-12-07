const jwt = require('jsonwebtoken')
const crypto = require('crypto')
require('dotenv').config()

function generateAccessToken(userId, sessionId) {
  return jwt.sign(
    {
      sub: String(userId),
      sid: String(sessionId),
      type: 'access',
    },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m' }
  )
}

function generateRefreshToken(userId) {
  return jwt.sign(
    {
      sub: String(userId),
      type: 'refresh',
      jti: crypto.randomUUID(),
    },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d' }
  )
}

function verifyAccessToken(token) {
  return jwt.verify(token, process.env.JWT_ACCESS_SECRET, {
    algorithms: ['HS256'],
  })
}

function verifyRefreshToken(token) {
  return jwt.verify(token, process.env.JWT_REFRESH_SECRET, {
    algorithms: ['HS256'],
  })
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex')
}

function generateRandomToken() {
  return crypto.randomBytes(32).toString('hex')
}

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  hashToken,
  generateRandomToken,
}