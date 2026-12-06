const categoryPaths = {
  '/admin/categories': {
    get: {
      tags: ['Categories'],
      summary: 'Listar categorías',
      security: [{ bearerAuth: [] }],
      responses: {
        200: { description: 'Listado de categorías' },
        401: { description: 'Usuario no autenticado' },
        403: { description: 'Permisos insuficientes' },
      },
    },

    post: {
      tags: ['Categories'],
      summary: 'Crear una categoría',
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object' },
            example: {
              name: 'Conciertos Nacionales',
            },
          },
        },
      },
      responses: {
        201: { description: 'Categoría creada' },
        400: { description: 'Nombre inválido o duplicado' },
        401: { description: 'Usuario no autenticado' },
        403: { description: 'Permisos insuficientes' },
      },
    },
  },

  '/admin/categories/{id}': {
    parameters: [
      {
        name: 'id',
        in: 'path',
        required: true,
        schema: { type: 'string' },
      },
    ],

    patch: {
      tags: ['Categories'],
      summary: 'Modificar una categoría',
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object' },
            example: {
              name: 'Eventos Musicales',
            },
          },
        },
      },
      responses: {
        200: { description: 'Categoría actualizada' },
        400: { description: 'Datos inválidos' },
        401: { description: 'Usuario no autenticado' },
        403: { description: 'Permisos insuficientes' },
        404: { description: 'Categoría no encontrada' },
      },
    },

    delete: {
      tags: ['Categories'],
      summary: 'Eliminar una categoría',
      security: [{ bearerAuth: [] }],
      responses: {
        204: { description: 'Categoría eliminada' },
        400: { description: 'Identificador inválido' },
        401: { description: 'Usuario no autenticado' },
        403: { description: 'Permisos insuficientes' },
        404: { description: 'Categoría no encontrada' },
        409: { description: 'La categoría está siendo utilizada por eventos' },
      },
    },
  },
}

module.exports = categoryPaths