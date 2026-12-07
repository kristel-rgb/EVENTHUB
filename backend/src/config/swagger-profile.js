const profilePaths = {
  '/auth/google/callback': {
    get: {
      tags: ['Authentication'],
      summary: 'Procesar la autenticación de Google',
      parameters: [
        {
          name: 'code',
          in: 'query',
          schema: { type: 'string' },
        },
        {
          name: 'state',
          in: 'query',
          schema: { type: 'string' },
        },
      ],
      responses: {
        302: { description: 'Redirección al frontend' },
      },
    },
  },

  '/me/complete-profile': {
    post: {
      tags: ['Profile'],
      summary: 'Completar el perfil del usuario',
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object' },
            example: {
              firstName: 'Ana',
              lastName1: 'Mora',
              lastName2: 'Rojas',
              username: 'anamora',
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
        200: { description: 'Perfil completado' },
        400: { description: 'Datos inválidos' },
        401: { description: 'Usuario no autenticado' },
        403: { description: 'Permisos insuficientes' },
      },
    },
  },

  '/me': {
    patch: {
      tags: ['Profile'],
      summary: 'Actualizar los datos personales',
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: [
                'firstName',
                'lastName1',
                'phone',
                'birthDate',
                'address',
              ],
              properties: {
                firstName: { type: 'string' },
                lastName1: { type: 'string' },
                lastName2: { type: 'string' },
                phone: { type: 'string' },
                birthDate: {
                  type: 'string',
                  format: 'date',
                },
                organizationName: { type: 'string' },
                address: {
                  type: 'object',
                  required: ['province', 'canton'],
                  properties: {
                    province: { type: 'string' },
                    canton: { type: 'string' },
                    line: { type: 'string' },
                  },
                },
              },
            },
            example: {
              firstName: 'Ana',
              lastName1: 'Mora',
              lastName2: 'Rojas',
              phone: '88881234',
              birthDate: '2000-01-01',
              address: {
                province: 'Alajuela',
                canton: 'San Carlos',
                line: 'Ciudad Quesada',
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Perfil actualizado' },
        400: { description: 'Datos inválidos' },
        401: { description: 'Usuario no autenticado' },
        403: { description: 'Permisos insuficientes' },
        404: { description: 'Usuario no encontrado' },
      },
    },
  },

  '/me/password': {
    post: {
      tags: ['Profile'],
      summary: 'Cambiar la contraseña del usuario',
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['currentPassword', 'newPassword'],
              properties: {
                currentPassword: {
                  type: 'string',
                  format: 'password',
                },
                newPassword: {
                  type: 'string',
                  format: 'password',
                  minLength: 8,
                },
              },
            },
            example: {
              currentPassword: 'ExamplePassword123',
              newPassword: 'NewPassword456!',
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Contraseña actualizada',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  closedSessions: { type: 'integer' },
                },
              },
            },
          },
        },
        400: { description: 'Contraseña incorrecta o inválida' },
        401: { description: 'Usuario no autenticado' },
        403: { description: 'Permisos insuficientes' },
        404: { description: 'Usuario no encontrado' },
      },
    },
  },
}

module.exports = profilePaths