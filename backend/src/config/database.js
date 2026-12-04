const mongoose = require('mongoose')
const env = require('./env')

async function connectDatabase(uri = env.mongoUri) {
  await mongoose.connect(uri)
  console.info('Conexión a MongoDB establecida.')
  return mongoose.connection
}

module.exports = { connectDatabase }
