const authPaths = {
  '/auth/register': {
    post: {
      tags: ['Authentication'],
      summary: 'Registrar un usuario',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            example: {
              firstName: 'Ana',
              lastName1: 'Mora',
              lastName2: 'Rojas',
              username: 'anamora',
              email: 'ana@example.com',
              password: 'Password123',
              phone: '88881234',
              idType: 'cedula',
              idNumber: '123456789',
              birthDate: '2000-01-01',
              province: 'Alajuela',
              canton: 'San Carlos',
              addressLine: 'Ciudad Quesada',
              acceptTerms: true,
            },
          },
        },
      },
      responses: {
        201: { description: 'Usuario registrado' },
        400: { description: 'Datos inválidos' },
        409: { description: 'Usuario o correo duplicado' },
      },
    },
  },

  '/auth/login': {
    post: {
      tags: ['Authentication'],
      summary: 'Iniciar sesión',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            example: {
              identifier: 'ana@example.com',
              password: 'Password123',
            },
          },
        },
      },
      responses: {
        200: { description: 'Sesión iniciada' },
        401: { description: 'Credenciales incorrectas' },
        403: { description: 'Cuenta deshabilitada' },
        429: { description: 'Demasiados intentos' },
      },
    },
  },

  '/auth/refresh': {
    post: {
      tags: ['Authentication'],
      summary: 'Renovar el token de acceso',
      responses: {
        200: { description: 'Token renovado' },
        401: { description: 'Sesión inválida o expirada' },
      },
    },
  },

  '/auth/logout': {
    post: {
      tags: ['Authentication'],
      summary: 'Cerrar sesión',
      security: [{ bearerAuth: [] }],
      responses: {
        204: { description: 'Sesión cerrada' },
      },
    },
  },

  '/auth/me': {
    get: {
      tags: ['Profile'],
      summary: 'Consultar el usuario autenticado',
      security: [{ bearerAuth: [] }],
      responses: {
        200: { description: 'Perfil del usuario' },
        401: { description: 'Usuario no autenticado' },
      },
    },
  },

  '/auth/google': {
    get: {
      tags: ['Authentication'],
      summary: 'Iniciar sesión con Google',
      responses: {
        302: { description: 'Redirección a Google' },
      },
    },
  },

  '/auth/google/exchange': {
    post: {
      tags: ['Authentication'],
      summary: 'Intercambiar el código de Google',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            example: {
              code: 'codigo-temporal',
            },
          },
        },
      },
      responses: {
        200: { description: 'Sesión iniciada' },
        400: { description: 'Código inválido o expirado' },
      },
    },
  },
}

module.exports = authPaths