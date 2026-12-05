const app = require('./app')
const { connectDatabase } = require('./config/database')
const env = require('./config/env')

async function startServer() {
  await connectDatabase()
  return app.listen(env.port, () => {
    console.info(`API de EventHub disponible en http://localhost:${env.port}/api/v1`)
  })
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error('No se pudo iniciar el servidor de EventHub.', error)
    process.exitCode = 1
  })
}

module.exports = { startServer }
