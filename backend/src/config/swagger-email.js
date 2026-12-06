const emailPaths = {
  '/auth/forgot-password': {
    post: {
      tags: ['Authentication'],
      summary: 'Solicitar recuperación de contraseña',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object' },
            example: {
              email: 'ana@example.com',
            },
          },
        },
      },
      responses: {
        204: { description: 'Solicitud procesada' },
        400: { description: 'Correo inválido' },
        429: { description: 'Demasiadas solicitudes' },
      },
    },
  },

  '/auth/reset-password/check': {
    get: {
      tags: ['Authentication'],
      summary: 'Comprobar token de recuperación',
      parameters: [
        {
          name: 'token',
          in: 'query',
          required: true,
          schema: { type: 'string' },
        },
      ],
      responses: {
        200: { description: 'Token válido' },
        400: { description: 'Token inválido, usado o expirado' },
      },
    },
  },

  '/auth/reset-password': {
    post: {
      tags: ['Authentication'],
      summary: 'Restablecer contraseña',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object' },
            example: {
              token: 'token-de-recuperacion',
              password: 'NewPassword123',
            },
          },
        },
      },
      responses: {
        200: { description: 'Contraseña actualizada' },
        400: { description: 'Token o contraseña inválidos' },
      },
    },
  },

  '/auth/verify-email': {
    post: {
      tags: ['Authentication'],
      summary: 'Verificar correo electrónico',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object' },
            example: {
              token: 'token-de-verificacion',
            },
          },
        },
      },
      responses: {
        200: { description: 'Correo verificado' },
        400: { description: 'Token inválido, usado o expirado' },
      },
    },
  },

  '/auth/resend-verification': {
    post: {
      tags: ['Authentication'],
      summary: 'Reenviar correo de verificación',
      security: [{}, { bearerAuth: [] }],
      requestBody: {
        required: false,
        content: {
          'application/json': {
            schema: { type: 'object' },
            example: {
              email: 'ana@example.com',
            },
          },
        },
      },
      responses: {
        204: { description: 'Solicitud procesada' },
        400: { description: 'Datos inválidos' },
        401: { description: 'Sesión inválida' },
        429: { description: 'Demasiadas solicitudes' },
      },
    },
  },
}

module.exports = emailPaths