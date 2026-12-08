const dotenv = require('dotenv')

dotenv.config()

const port = Number(process.env.PORT || 4000)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT debe ser un número entero entre 1 y 65535.')
}

const corsOrigins = (process.env.CORS_ORIGINS || 'http://localhost:3000')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean)

if (corsOrigins.includes('*')) {
  throw new Error('CORS_ORIGINS no admite "*"; configure orígenes concretos.')
}

// Cuántos proxies hay delante del backend (CloudFront = 1). Así req.ip es la IP real de cada persona
// y el límite de intentos (login, recuperar contraseña) no castiga a todos juntos.
const trustProxyValue = (process.env.TRUST_PROXY || '').trim()
const trustProxy = trustProxyValue === '' ? false : Number(trustProxyValue)
if (trustProxy !== false && (!Number.isInteger(trustProxy) || trustProxy < 0 || trustProxy > 5)) {
  throw new Error('TRUST_PROXY debe ser un número entero entre 0 y 5 (CloudFront = 1).')
}

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/eventhub',
  corsOrigins,
  trustProxy,
}
