// Synthetic only. One shared Harv refresh against a private loopback fake.
import { once } from 'node:events'
import { fakePod } from '../../packages/fake-pod/server.mjs'
import { nativeTransport } from '../../packages/core/native.mjs'
import { podState } from '../../packages/core/state.mjs'

const { server } = fakePod({ scenario: 'heat-call' })
server.listen(0, '127.0.0.1')
await once(server, 'listening')
try {
  const state = podState(nativeTransport({ host: '127.0.0.1:' + server.address().port }))
  await state.refresh()
  const { meta, observation } = state.read()
  if (meta.status !== 'fresh') throw new Error('Synthetic cache unavailable')
  console.log(JSON.stringify({ synthetic: true, meta, observation, syntheticKwh: 0 }))
} finally {
  server.close()
}
