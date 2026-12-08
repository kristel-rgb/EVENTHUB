const express = require('express')
const helmet = require('helmet')
const morgan = require('morgan')
const cookieParser = require('cookie-parser')
const swaggerUi = require('swagger-ui-express')
const swaggerDocument = require('./config/swagger')
const corsMiddleware = require('./config/cors')
const env = require('./config/env')

require('./models')

const routes = require('./routes')
const notFound = require('./middlewares/not-found')
const errorHandler = require('./middlewares/error-handler')

const app = express()

app.disable('x-powered-by')
// Detrás de CloudFront: confiar en el encabezado X-Forwarded-For que agrega el proxy (TRUST_PROXY=1)
app.set('trust proxy', env.trustProxy)
app.use(helmet())
app.use(corsMiddleware)

morgan.token('safe-url', req => req.originalUrl.split('?')[0])

app.use(morgan(':method :safe-url :status :response-time ms'))
app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())

app.get('/api/docs.json', (req, res) => {
  res.json(swaggerDocument)
})

app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument))

// La API nunca debe quedar en caché (CloudFront, proxies o el navegador):
// hay respuestas privadas (/me/tickets, /auth/me) y listados que cambian con cada compra.
app.use('/api/v1', (req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
})
app.use('/api/v1', routes)
app.use(notFound)
app.use(errorHandler)

module.exports = app