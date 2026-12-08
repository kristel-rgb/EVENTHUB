// Formatos para mostrar (correos, reportes) y datos personales protegidos
const TIME_ZONE = 'America/Costa_Rica'

function formatDateCR(value) {
  if (!value) return ''
  return new Intl.DateTimeFormat('es-CR', {
    timeZone: TIME_ZONE, dateStyle: 'medium', timeStyle: 'short',
  }).format(new Date(value))
}

function formatColones(value) {
  return `₡${Math.round(Number(value) || 0).toLocaleString('es-CR')}`
}

/** ana.mora@correo.cr -> a••••a@correo.cr */
function maskEmail(email) {
  const [user = '', domain = ''] = String(email || '').split('@')
  return `${user.slice(0, 1)}••••${user.length > 1 ? user.slice(-1) : ''}@${domain}`
}

/** Código corto de una reservación: R-1A2B */
function reservationCode(id) {
  return `R-${String(id).slice(-4).toUpperCase()}`
}

/** "Ana" + "Mora" -> "Ana M." (reseñas y actividad reciente) */
function shortName(user) {
  if (!user) return 'Cliente'
  const initial = (user.lastName1 || '').trim().charAt(0)
  return initial ? `${user.firstName} ${initial}.` : (user.firstName || user.name || 'Cliente')
}

/** Expresión regular que ignora mayúsculas y tildes: "jose" encuentra "José" */
function accentInsensitiveRegex(text) {
  const groups = { a: 'aáàäâ', e: 'eéèëê', i: 'iíìïî', o: 'oóòöô', u: 'uúùüû', n: 'nñ' }
  const pattern = String(text)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/[aeioun]/g, letter => `[${groups[letter]}]`)
  return new RegExp(pattern, 'i')
}

module.exports = { formatDateCR, formatColones, maskEmail, reservationCode, shortName, accentInsensitiveRegex, TIME_ZONE }
