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
}

module.exports = profilePaths