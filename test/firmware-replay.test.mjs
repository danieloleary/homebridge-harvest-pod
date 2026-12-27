import assert from 'node:assert/strict'
import test from 'node:test'
import { mapNative } from '../packages/core/model.mjs'
import { nativeTransport } from '../packages/core/native.mjs'
import { replays } from './fixtures/firmware-2.5.24.mjs'
import { fake, iso } from './support.mjs'
import { testTimeout } from './timeouts.mjs'

const firmware = '2.5.24'
const reads = ['/api/installer-data', '/api/properties', '/get-system-profile', '/get-software-status']

for (const { name, installerData, properties, expected } of replays) {
  test(`firmware ${firmware} replay preserves ${name} through the decoder and authenticated transport`,
    { timeout: testTimeout(10_000) }, async t => {
      const time = installerData.data.snapshot.TS
      const decoded = mapNative(installerData.data, properties.data, firmware)
      assert.partialDeepStrictEqual(decoded, {
        source: 'native', time, observedAt: iso(time), firmware, ...expected,
      })

      const { host, pod } = await fake(t, { auth: true, installerData, properties })
      // The profile and software routes are simulated metadata on this build.
      pod.firmware(firmware)
      const transport = nativeTransport({
        host, podUsername: 'FixturePod', podAppPassword: 'test-app-password-fixture',
      })
      assert.deepEqual(await transport.latest(), decoded)
      assert.deepEqual(await transport.latest(), decoded)
      assert.deepEqual(pod.requests.map(r => r.path), ['/login', ...reads, ...reads])
    })
}
