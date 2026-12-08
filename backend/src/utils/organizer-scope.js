const mongoose = require('mongoose')

/**
 * De quién son los eventos que se consultan:
 * - organización: siempre los suyos (sale del token, nunca de un parámetro);
 * - Super Admin: todos, o los de una organización si manda ?organizer=<id> (API 2.24).
 * Devuelve el id como texto, o null para "todos".
 */
function organizerScope(user, requestedOrganizer) {
  if (user.role !== 'admin') return String(user._id)
  if (requestedOrganizer && mongoose.isObjectIdOrHexString(requestedOrganizer)) return String(requestedOrganizer)
  return null
}

module.exports = { organizerScope }
