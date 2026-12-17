import { transportFor } from '../../packages/core/index.mjs'

const [dbPath, storagePath] = process.argv.slice(2)
const transport = transportFor({ dbPath }, { storagePath, retainSnapshot: true })
await transport.latest()
process.send('ready')
process.on('message', async () => {
  await transport.close()
  process.disconnect()
})
