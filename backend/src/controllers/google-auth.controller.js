const crypto = require('crypto')
const service = require('../services/google-auth.service')
const AppError = require('../utils/app-error')

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/api/v1/auth/google',
}

function safeRedirect(value) {
  if (
    typeof value === 'string' &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.includes('\\')
  ) {
    return value
  }

  return '/'
}

function startGoogle(req, res, next) {
  try {
    const state = crypto.randomBytes(32).toString('hex')

    res.cookie('googleState', state, {
      ...cookieOptions,
      maxAge: 10 * 60 * 1000,
    })

    res.cookie('googleRedirect', safeRedirect(req.query.redirect), {
      ...cookieOptions,
      maxAge: 10 * 60 * 1000,
    })

    return res.redirect(service.getGoogleUrl(state))
  } catch (error) {
    next(error)
  }
}

async function callback(req, res) {
  const frontendUrl = process.env.FRONTEND_URL
  const target = new URL('/auth/google/callback', frontendUrl)

  const state = req.cookies?.googleState
  const redirect = safeRedirect(req.cookies?.googleRedirect)

  res.clearCookie('googleState', cookieOptions)
  res.clearCookie('googleRedirect', cookieOptions)

  try {
    if (!state || state !== req.query.state) {
      throw new AppError(400, 'INVALID_STATE', 'Estado no válido.')
    }

    if (req.query.error === 'access_denied') {
      target.searchParams.set('error', 'access_denied')
      return res.redirect(target.toString())
    }

    if (typeof req.query.code !== 'string' || !req.query.code) {
      throw new AppError(400, 'INVALID_CODE', 'Código no válido.')
    }

    const code = await service.loginWithGoogle(req.query.code)

    target.searchParams.set('code', code)
    target.searchParams.set('redirect', redirect)

    return res.redirect(target.toString())
  } catch (error) {
  console.error('Google OAuth error:', error.name, error.code, error.message)

  const errors = {
      ACCOUNT_DISABLED: 'account_disabled',
      EMAIL_NOT_VERIFIED: 'email_not_verified',
    }

    target.searchParams.set(
      'error',
      errors[error.code] || 'google_error'
    )

    return res.redirect(target.toString())
  }
}

async function exchange(req, res, next) {
  try {
    const { code } = req.body

    if (typeof code !== 'string' || !code) {
      throw new AppError(
        400,
        'GOOGLE_CODE_INVALID',
        'El código no es válido.'
      )
    }

    const result = await service.exchangeCode(code)

    res.cookie('refreshToken', result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/api/v1/auth',
      expires: result.session.expiresAt,
    })

    return res.status(200).json({
      accessToken: result.accessToken,
      expiresAt: result.expiresAt,
      user: result.user,
      isNew: result.isNew,
    })
  } catch (error) {
    next(error)
  }
}

module.exports = {
  startGoogle,
  callback,
  exchange,
}