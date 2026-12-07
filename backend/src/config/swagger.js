const authPaths = require('./swagger-auth')
const emailPaths = require('./swagger-email')
const profilePaths = require('./swagger-profile')
const userPaths = require('./swagger-users')
const categoryPaths = require('./swagger-categories')
const reviewStatsPaths = require('./swagger-reviews-stats')
const reservationPaths = require('./swagger-reservations')

const swaggerDocument = {
  openapi: '3.0.3',
  info: {
    title: 'EventHub API',
    version: '1.0.0',
    description: 'API REST para la gestión de eventos y reservaciones.',
  },
  servers: [
    {
      url: '/api/v1',
      description: 'EventHub API',
    },
  ],
  tags: [
    { name: 'Authentication' },
    { name: 'Profile' },
    { name: 'Users' },
    { name: 'Permissions' },
    { name: 'Categories' },
    { name: 'Reviews' },
    { name: 'Statistics' },
    { name: 'Reservations' },
    { name: 'Organizer' },
    { name: 'Check-in' },
    { name: 'Files' },
    { name: 'Reports' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  paths: {
    ...authPaths,
    ...emailPaths,
    ...profilePaths,
    ...userPaths,
    ...categoryPaths,
    ...reviewStatsPaths,
    ...reservationPaths,
  },
}

module.exports = swaggerDocument