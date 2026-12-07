const reviewStatsPaths = {
  '/admin/reviews': {
    get: {
      tags: ['Reviews'],
      summary: 'Consultar reseñas para moderación',
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'status',
          in: 'query',
          schema: {
            type: 'string',
            enum: ['flagged', 'visible', 'hidden'],
            default: 'flagged',
          },
        },
        {
          name: 'q',
          in: 'query',
          schema: { type: 'string' },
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
        200: { description: 'Listado de reseñas' },
        400: { description: 'Filtros inválidos' },
        401: { description: 'Usuario no autenticado' },
        403: { description: 'Permisos insuficientes' },
      },
    },
  },

  '/admin/reviews/{id}': {
    patch: {
      tags: ['Reviews'],
      summary: 'Ocultar o restaurar una reseña',
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' },
        },
      ],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object' },
            example: {
              hidden: true,
              reason: 'Contiene enlaces no permitidos',
            },
          },
        },
      },
      responses: {
        200: { description: 'Reseña actualizada' },
        400: { description: 'Datos inválidos' },
        401: { description: 'Usuario no autenticado' },
        403: { description: 'Permisos insuficientes' },
        404: { description: 'Reseña no encontrada' },
      },
    },
  },

  '/admin/stats': {
    get: {
      tags: ['Statistics'],
      summary: 'Consultar estadísticas generales',
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'period',
          in: 'query',
          schema: {
            type: 'integer',
            enum: [7, 30, 90],
            default: 30,
          },
        },
      ],
      responses: {
        200: { description: 'Estadísticas generales del sistema' },
        400: { description: 'Periodo inválido' },
        401: { description: 'Usuario no autenticado' },
        403: { description: 'Permisos insuficientes' },
      },
    },
  },
}

module.exports = reviewStatsPaths