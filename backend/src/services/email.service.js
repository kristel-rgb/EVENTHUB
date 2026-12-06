const {
  correoVerificacion,
  correoRecuperacion,
  correoInvitacion,
  correoContrasenaCambiada,
} = require('../../../cloud/correos')

function sendVerificationEmail(user, token) {
  return correoVerificacion(user.email, user.name, token)
}

function sendPasswordResetEmail(user, token) {
  return correoRecuperacion(user.email, user.name, token)
}

function sendInvitationEmail(user, token) {
  return correoInvitacion(user.email, user.name, token)
}

function sendPasswordChangedEmail(user) {
  return correoContrasenaCambiada(user.email, user.name)
}

module.exports = {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendInvitationEmail,
  sendPasswordChangedEmail,
}