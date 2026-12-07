// Documentación (OpenAPI) de reservaciones, entradas, validación en la puerta, panel del organizador,
// reseñas públicas, novedades, imágenes y reportes. Contrato completo: docs/api/README.md
const auth = [{ bearerAuth: [] }]
const json = example => ({ required: true, content: { 'application/json': { schema: { type: 'object' }, example } } })
const id = name => ({ name, in: 'path', required: true, schema: { type: 'string' } })
const query = (name, description) => ({ name, in: 'query', required: false, schema: { type: 'string' }, description })
const common = { 401: { description: 'Sin sesión o sesión vencida' }, 403: { description: 'Sin permiso' } }

module.exports = {
  '/events/{id}/reservations': {
    post: {
      tags: ['Reservations'], summary: 'Comprar entradas de un tipo (sin sobreventa)', security: auth,
      parameters: [id('id')], requestBody: json({ quantity: 2, ticketType: '6740d0000000000000000002' }),
      responses: {
        201: { description: 'Reservación confirmada y entradas emitidas' }, ...common,
        400: { description: 'INVALID_TICKET_TYPE o INVALID_QUANTITY' }, 404: { description: 'EVENT_NOT_FOUND' },
        409: { description: 'EVENT_NOT_AVAILABLE, EVENT_FINISHED o NOT_ENOUGH_SPOTS' },
      },
    },
  },
  '/me/tickets': { get: { tags: ['Reservations'], summary: 'Mis entradas con su QR firmado', security: auth, responses: { 200: { description: 'Entradas' }, ...common } } },
  '/me/reservations': {
    get: { tags: ['Reservations'], summary: 'Mis reservaciones', security: auth, parameters: [query('status', 'pending | confirmed | cancelled')], responses: { 200: { description: 'Reservaciones' }, ...common } },
  },
  '/me/reservations/{id}/cancel': {
    post: { tags: ['Reservations'], summary: 'Cancelar mi reservación (respeta la política del evento)', security: auth, parameters: [id('id')], responses: { 200: { description: 'Cancelada' }, ...common, 404: { description: 'RESERVATION_NOT_FOUND' }, 409: { description: 'CANCELLATION_WINDOW_CLOSED, TICKETS_ALREADY_USED…' } } },
  },
  '/me/reservations/{id}/resend': {
    post: { tags: ['Reservations'], summary: 'Reenviar mis entradas por correo', security: auth, parameters: [id('id')], responses: { 200: { description: '{ sentTo, sentAt }' }, ...common, 429: { description: 'RESEND_TOO_SOON' } } },
  },
  '/me/feed': { get: { tags: ['Reservations'], summary: 'Novedades del inicio del cliente', security: auth, responses: { 200: { description: '{ items }' }, ...common } } },
  '/organizer/reservations': {
    get: {
      tags: ['Organizer'], summary: 'Reservaciones de mis eventos (búsqueda, conteos y resumen)', security: auth,
      parameters: [query('event'), query('status'), query('q', 'Nombre, correo, R-1A2B o EH-12345678'), query('sort', 'recent | oldest | total | quantity'), query('page'), query('limit'), query('organizer', 'Solo Super Admin')],
      responses: { 200: { description: 'Lista paginada' }, ...common, 404: { description: 'EVENT_NOT_FOUND' } },
    },
  },
  '/organizer/reservations/{id}': { get: { tags: ['Organizer'], summary: 'Detalle con datos de contacto y entradas', security: auth, parameters: [id('id')], responses: { 200: { description: 'Detalle' }, ...common } } },
  '/organizer/reservations/{id}/cancel': { post: { tags: ['Organizer'], summary: 'Cancelar una reservación', security: auth, parameters: [id('id')], responses: { 200: { description: 'Cancelada' }, ...common } } },
  '/organizer/reservations/{id}/resend': { post: { tags: ['Organizer'], summary: 'Reenviar las entradas al cliente', security: auth, parameters: [id('id')], responses: { 200: { description: 'Enviado' }, ...common } } },
  '/organizer/events/{id}': { get: { tags: ['Organizer'], summary: 'Evento propio para el formulario de edición', security: auth, parameters: [id('id')], responses: { 200: { description: 'Evento' }, ...common, 404: { description: 'EVENT_NOT_FOUND' } } } },
  '/organizer/stats': { get: { tags: ['Organizer'], summary: 'Resumen del organizador', security: auth, parameters: [query('period', '7 | 30 | 90'), query('organizer', 'Solo Super Admin')], responses: { 200: { description: 'Estadísticas' }, ...common } } },
  '/organizer/checkin/events': { get: { tags: ['Check-in'], summary: 'Eventos que se pueden validar ahora', security: auth, responses: { 200: { description: 'Eventos con contador' }, ...common } } },
  '/organizer/checkin': { get: { tags: ['Check-in'], summary: 'Contador y últimas validaciones de un evento', security: auth, parameters: [query('event')], responses: { 200: { description: 'Estado' }, ...common } } },
  '/tickets/validate': {
    post: {
      tags: ['Check-in'], summary: 'Validar una entrada en la puerta (una sola vez)', security: auth,
      requestBody: json({ event: '6740a0a0…', qrValue: 'EH1.…', gate: 'Puerta 1' }),
      responses: { 200: { description: 'Válida' }, ...common, 404: { description: 'TICKET_INVALID' }, 409: { description: 'TICKET_ALREADY_USED, TICKET_WRONG_EVENT, TICKET_CANCELLED…' } },
    },
  },
  '/tickets/{id}/undo-validation': { post: { tags: ['Check-in'], summary: 'Deshacer una validación (2 minutos, quien la hizo)', security: auth, parameters: [id('id')], responses: { 200: { description: 'Revertida' }, ...common, 409: { description: 'UNDO_EXPIRED o TICKET_NOT_USED' } } } },
  '/events/{id}/reviews': {
    get: { tags: ['Reviews'], summary: 'Reseñas públicas de un evento', parameters: [id('id'), query('sort', 'recent | best | worst'), query('page'), query('limit')], responses: { 200: { description: 'Reseñas, resumen y si puede calificar' }, 404: { description: 'EVENT_NOT_FOUND' } } },
    post: { tags: ['Reviews'], summary: 'Calificar un evento al que asistió', security: auth, parameters: [id('id')], requestBody: json({ rating: 5, comment: 'Excelente sonido y muy puntual.' }), responses: { 201: { description: 'Creada' }, ...common, 409: { description: 'REVIEW_EXISTS' } } },
  },
  '/reviews/{id}': {
    patch: { tags: ['Reviews'], summary: 'Editar mi reseña', security: auth, parameters: [id('id')], requestBody: json({ rating: 4, comment: 'Muy bueno, volvería.' }), responses: { 200: { description: 'Editada' }, ...common, 409: { description: 'REVIEW_HIDDEN' } } },
    delete: { tags: ['Reviews'], summary: 'Borrar mi reseña', security: auth, parameters: [id('id')], responses: { 200: { description: '{ summary }' }, ...common } },
  },
  '/files/upload-intent': { post: { tags: ['Files'], summary: 'URL prefirmada de S3 para subir la imagen del evento', security: auth, requestBody: json({ fileName: 'afiche.png', contentType: 'image/png', size: 250000 }), responses: { 200: { description: '{ uploadUrl, fileUrl }' }, 400: { description: 'Tipo o tamaño no permitido' }, ...common } } },
  '/reports': {
    post: { tags: ['Reports'], summary: 'Pedir un reporte CSV o PDF (Lambda)', security: auth, requestBody: json({ type: 'event-reservations', format: 'csv', eventId: '6740a0a0…' }), responses: { 202: { description: 'En proceso' }, ...common } },
    get: { tags: ['Reports'], summary: 'Mis últimos 10 reportes', security: auth, responses: { 200: { description: 'Reportes' }, ...common } },
  },
  '/reports/{id}': { get: { tags: ['Reports'], summary: 'Estado del reporte y URL firmada (15 min)', security: auth, parameters: [id('id')], responses: { 200: { description: 'Reporte' }, ...common, 404: { description: 'REPORT_NOT_FOUND' } } } },
}
