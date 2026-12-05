const mongoose = require('mongoose')
const { MongoMemoryReplSet } = require('mongodb-memory-server')

jest.setTimeout(120_000)

async function startMongoReplicaSet() {
  const replicaSet = await MongoMemoryReplSet.create({
    instanceOpts: [{ launchTimeout: 120_000 }],
    replSet: { count: 1 },
  })

  try {
    await mongoose.connect(replicaSet.getUri('eventhub_test'))
  } catch (error) {
    await replicaSet.stop()
    throw error
  }

  return async function stopMongoReplicaSet() {
    await mongoose.disconnect()
    await replicaSet.stop()
  }
}

module.exports = { startMongoReplicaSet }
