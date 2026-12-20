// Synthetic fixture process for the disposable HA proof. All upstream changes
// happen via private stdio, never through a client-facing command route.
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { podState } from '../../packages/core/index.mjs'
import { normalizeObservation } from '../../packages/core/model.mjs'
import { syntheticCacheServer } from './cache.mjs'

const deviceId = randomBytes(16).toString('hex')
const fixture = (source, fields) => {
  let observation
  const values = { ...fields }
  const state = podState({ source, latest: async () => observation })
  const advance = async (patch = {}) => {
    Object.assign(values, patch)
    observation = normalizeObservation(source, { ...values, time: Date.now() })
    await state.refresh()
  }
  return {
    state,
    advance,
    async withdraw() {
      observation = null
      await state.refresh()
    },
  }
}

const a = fixture('native', { gallons: 70, capacity: 219, tankTemp: 138, hotWaterTemp: 120, draw: 0, call: 'heat', watts: 879 })
const b = fixture('logger-db', { gallons: 0, capacity: 219, tankTemp: 120, hotWaterTemp: 110, draw: 1, call: 'off', watts: 0 })

async function open(fixture) {
  await fixture.advance()
  const binding = { householdId: randomBytes(16).toString('hex'), deviceId, key: 'hp-ha+' + randomBytes(32).toString('hex') }
  const { server, revoke } = syntheticCacheServer(fixture.state, binding)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return { server, revoke, config: { port: server.address().port, access_key: binding.key } }
}

const [first, second] = await Promise.all([open(a), open(b)])
// Private subprocess pipe consumed by the proof, never echoed or persisted.
process.stdout.write(JSON.stringify([first.config, second.config]) + '\n')
try {
  const lines = createInterface({ input: process.stdin })
  for await (const command of lines) {
    if (command === 'missing') await a.advance({ tankTemp: null, call: null, watts: 0 })
    else if (command === 'withdraw') await a.withdraw()
    else if (command === 'recover') await a.advance({ tankTemp: 138, call: 'heat', watts: 879 })
    else if (command === 'revoke') first.revoke()
    else throw Error('Unknown fixture command')
    process.stdout.write('ok\n')
  }
} finally {
  first.server.close()
  second.server.close()
}
