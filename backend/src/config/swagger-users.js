const userPaths = {
  '/admin/users': {
    get: {
      tags: ['Users'],
      summary: 'Listar cuentas de usuarios',
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'q',
          in: 'query',
          schema: { type: 'string' },
        },
        {
          name: 'kind',
          in: 'query',
          schema: {
            type: 'string',
            enum: ['attendee', 'organization', 'venue', 'admin'],
          },
        },
        {
          name: 'status',
          in: 'query',
          schema: {
            type: 'string',
            enum: ['active', 'disabled', 'invited'],
          },
        },
        {
          name: 'page',
          in: 'query',
          schema: {
            type: 'integer',
            minimum: 1,
            default: 1,
          },
        },
        {
          name: 'limit',
          in: 'query',
          schema: {
            type: 'integer',
            minimum: 1,
            maximum: 50,
            default: 20,
          },
        },
      ],
      responses: {
        200: { description: 'Listado de usuarios' },
        400: { description: 'Filtros inválidos' },
        401: { description: 'Usuario no autenticado' },
        403: { description: 'Permisos insuficientes' },
      },
    },

    post: {
      tags: ['Users'],
      summary: 'Crear una cuenta mediante invitación',
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object' },
            example: {
              kind: 'organization',
              organizationName: 'Eventos San Carlos',
              firstName: 'Ana',
              lastName1: 'Mora',
              username: 'anamora',
              email: 'ana@example.com',
              phone: '88881234',
            },
          },
        },
      },
      responses: {
        201: { description: 'Cuenta creada e invitación enviada' },
        400: { description: 'Datos inválidos o duplicados' },
        401: { description: 'Usuario no autenticado' },
        403: { description: 'Permisos insuficientes' },
      },
    },
  },

  '/admin/users/{id}': {
    parameters: [
      {
        name: 'id',
        in: 'path',
        required: true,
        schema: { type: 'string' },
      },
    ],

    get: {
      tags: ['Users'],
      summary: 'Consultar el detalle de una cuenta',
      security: [{ bearerAuth: [] }],
      responses: {
        200: { description: 'Detalle del usuario' },
        400: { description: 'Identificador inválido' },
        401: { description: 'Usuario no autenticado' },
        403: { description: 'Permisos insuficientes' },
        404: { description: 'Usuario no encontrado' },
      },
    },

    patch: {
      tags: ['Users'],
      summary: 'Modificar una cuenta',
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object' },
            example: {
              status: 'disabled',
            },
          },
        },
      },
      responses: {
        200: { description: 'Cuenta actualizada' },
        400: { description: 'Datos inválidos' },
        401: { description: 'Usuario no autenticado' },
        403: { description: 'Permisos insuficientes' },
        404: { description: 'Usuario no encontrado' },
        409: { description: 'No se puede modificar la propia cuenta' },
      },
    },
  },

  '/admin/permissions': {
    get: {
      tags: ['Permissions'],
      summary: 'Consultar el catálogo de permisos',
      security: [{ bearerAuth: [] }],
      responses: {
        200: { description: 'Catálogo de permisos' },
        401: { description: 'Usuario no autenticado' },
        403: { description: 'Permisos insuficientes' },
      },
    },
  },

  '/admin/organizers': {
    get: {
      tags: ['Users'],
      summary: 'Listar organizaciones y lugares de eventos',
      security: [{ bearerAuth: [] }],
      responses: {
        200: { description: 'Listado de organizadores' },
        401: { description: 'Usuario no autenticado' },
        403: { description: 'Permisos insuficientes' },
      },
    },
  },
}

module.exports = userPaths