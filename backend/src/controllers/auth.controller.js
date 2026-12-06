const service = require('../services/auth.service')
const { verifyAccessToken } = require('../utils/auth-tokens')
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/api/v1/auth',
}

function sendSession(res, result) {
  res.cookie('refreshToken', result.refreshToken, {
    ...cookieOptions,
    expires: result.session.expiresAt,
  })

  return res.status(200).json({
    accessToken: result.accessToken,
    expiresAt: result.expiresAt,
    user: result.user,
  })
}

async function register(req, res, next) {
  try {
    const user = await service.register(req.body)
    return res.status(201).json({ user })
  } catch (error) {
    next(error)
  }
}

async function login(req, res, next) {
  try {
    const { identifier, password } = req.body
    const result = await service.login(identifier, password)

    return sendSession(res, result)
  } catch (error) {
    next(error)
  }
}

async function refresh(req, res, next) {
  try {
    const result = await service.refresh(req.cookies?.refreshToken)

    return sendSession(res, result)
  } catch (error) {
    next(error)
  }
}

async function logout(req, res, next) {
  try {
    const authorization = req.get('Authorization')
    let sessionId = null

    if (authorization?.startsWith('Bearer ')) {
      try {
        const payload = verifyAccessToken(authorization.slice(7))

        if (payload.type === 'access') {
          sessionId = payload.sid
        }
      } catch {
        sessionId = null
      }
    }

    await service.logout(
      req.cookies?.refreshToken,
      sessionId
    )

    res.clearCookie('refreshToken', cookieOptions)

    return res.status(204).send()
  } catch (error) {
    next(error)
  }
}

async function getMe(req, res, next) {
  try {
    const user = await service.getMe(req.user._id)

    return res.status(200).json(user)
  } catch (error) {
    next(error)
  }
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  getMe,
}