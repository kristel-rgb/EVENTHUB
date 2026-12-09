// Correos de reservaciones (Persona 4: cloud/correos.js con SES).
// Si el correo falla, la operación NO se revierte: se registra el error y se sigue.
const { correoEntradas, correoCancelacion, correoRecordatorio } = require('../../../cloud/correos')
const { formatDateCR } = require('../utils/display')

function eventForEmail(event) {
  return { name: event.name, date: formatDateCR(event.date), location: event.location }
}

async function safeSend(label, send) {
  try {
    await send()
    return true
  } catch (error) {
    console.error(`No se pudo enviar el correo (${label}):`, error.message)
    return false
  }
}

function sendTickets(user, event, codes) {
  return safeSend('entradas', () => correoEntradas(user.email, user.name, eventForEmail(event), codes))
}

function sendCancellation(user, event, reason) {
  return safeSend('cancelación', () => correoCancelacion(user.email, user.name, eventForEmail(event), reason))
}

function sendReminder(user, event) {
  return safeSend('recordatorio', () => correoRecordatorio(user.email, user.name, eventForEmail(event)))
}

module.exports = { sendTickets, sendCancellation, sendReminder }
