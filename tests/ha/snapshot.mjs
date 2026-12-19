// Synthetic only. One shared Harv refresh against a private loopback fake.
import { once } from 'node:events'
import { fakePod } from '../../packages/fake-pod/server.mjs'
import { nativeTransport } from '../../packages/core/native.mjs'
import { podState } from '../../packages/core/state.mjs'
import { createMatter2Sandbox } from '../../packages/homebridge/matter2-sandbox.mjs'

const { server } = fakePod({ scenario: 'heat-call' })
server.listen(0, '127.0.0.1')
await once(server, 'listening')
try {
  const state = podState(nativeTransport({ host: '127.0.0.1:' + server.address().port }))
  await state.refresh()
  const installationId = 'harv-synthetic'
  const audience = 'ha-native'
  const sandbox = createMatter2Sandbox()
  sandbox.register(installationId, state)
  const grant = sandbox.enroll(installationId, audience)
  const cache = sandbox.request(grant, { installationId, audience, operation: 'read' })
  if (cache.meta.status !== 'fresh') throw new Error('Synthetic cache unavailable')
  console.log(JSON.stringify({ ...cache, syntheticKwh: 0 }))
} finally {
  server.close()
}
