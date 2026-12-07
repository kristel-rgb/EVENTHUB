const {
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  hashToken,
  generateRandomToken,
} = require('../src/utils/auth-tokens')

beforeAll(() => {
  process.env.JWT_ACCESS_SECRET = 'test-access-secret'
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret'
})

describe('Authentication tokens', () => {
  test('Generates a valid access token', () => {
    const token = generateAccessToken('user123', 'session123')
    const payload = verifyAccessToken(token)

    expect(payload.sub).toBe('user123')
    expect(payload.sid).toBe('session123')
    expect(payload.type).toBe('access')
  })

  test('Generates a valid refresh token', () => {
    const token = generateRefreshToken('user123')
    const payload = verifyRefreshToken(token)

    expect(payload.sub).toBe('user123')
    expect(payload.type).toBe('refresh')
  })

  test('Rejects invalid tokens', () => {
    expect(() => verifyAccessToken('invalid')).toThrow()
  })

  test('Rejects refresh token as access token', () => {
    const token = generateRefreshToken('user123')

    expect(() => verifyAccessToken(token)).toThrow()
  })

  test('Generates unique refresh tokens', () => {
    expect(generateRefreshToken('user123'))
      .not.toBe(generateRefreshToken('user123'))
  })

  test('Hashes tokens correctly', () => {
    const hash = hashToken('example-token')

    expect(hash).toHaveLength(64)
    expect(hash).not.toBe('example-token')
    expect(hashToken('example-token')).toBe(hash)
  })

  test('Generates unique random tokens', () => {
    expect(generateRandomToken()).not.toBe(generateRandomToken())
  })
})