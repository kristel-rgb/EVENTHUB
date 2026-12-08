// Contenido del código QR de cada entrada.
// Formato: EH1.<id de la entrada>.<firma>
// La firma es un HMAC-SHA256 con QR_SECRET: nadie puede inventar una entrada válida
// sin conocer el secreto, y la entrada se busca por su id solo si la firma es correcta.
const crypto = require('crypto')

const PREFIX = 'EH1'

function secret() {
  const value = process.env.QR_SECRET || process.env.JWT_ACCESS_SECRET
  if (!value) throw new Error('QR_SECRET debe estar configurado.')
  return value
}

function sign(ticketId) {
  return crypto.createHmac('sha256', secret()).update(`${PREFIX}.${ticketId}`).digest('base64url').slice(0, 32)
}

function createQrValue(ticketId) {
  return `${PREFIX}.${String(ticketId)}.${sign(String(ticketId))}`
}

/** Devuelve el id de la entrada si el QR es auténtico, o null */
function readQrValue(value) {
  if (typeof value !== 'string') return null
  const [prefix, ticketId, signature] = value.trim().split('.')
  if (prefix !== PREFIX || !/^[a-f0-9]{24}$/i.test(ticketId || '') || !signature) return null
  const expected = Buffer.from(sign(ticketId))
  const given = Buffer.from(signature)
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null
  return ticketId
}

/** Código corto que se escribe a mano en la puerta: EH-48213907 */
function createTicketCode() {
  return `EH-${crypto.randomInt(10_000_000, 100_000_000)}`
}

/** "eh 4821-3907" -> "EH-48213907" (o null si no tiene números) */
function normalizeTicketCode(value) {
  const digits = String(value || '').replace(/\D/g, '')
  return digits ? `EH-${digits}` : null
}

module.exports = { createQrValue, readQrValue, createTicketCode, normalizeTicketCode }
