#!/usr/bin/env node
// Pre-push guard for the tests that wait on real time: native response
// deadlines, spawned bridges, HAP pairing. Their budgets are tuned on a
// healthy machine; a starved CI runner spends them before the work starts,
// and the failure only surfaces as GitHub mail after the push. This guard
// runs the sensitive files repeatedly, then once with CI budgets, so a
// wobbly test fails here first. Run it before pushing a release branch.
// (Standing rule, Dec 24, 2026: runs should pass the first time.)
import { spawnSync } from 'node:child_process'

const repeat = [
  'test/failure-honesty.test.mjs',
  'test/pod-spacing.test.mjs',
  'test/polling.test.mjs',
  'test/remote-pilot.test.mjs',
  'test/native-drift.test.mjs',
  'test/native-history.test.mjs',
]
const once = ['test/child-bridge.test.mjs']

function run(files, env, label) {
  const r = spawnSync('node', ['--test', ...files], {
    stdio: 'inherit',
    env: { ...process.env, ...env },
  })
  if (r.status !== 0) {
    console.error(`deflake guard FAILED at ${label}. Do not push; the failure CI would mail about is right here.`)
    process.exit(1)
  }
  console.log(`deflake guard: ${label} passed`)
}

for (let i = 1; i <= 3; i++) run(repeat, {}, `repeat ${i} of 3`)
run([...repeat, ...once], { CI: '1' }, 'CI budgets, full sensitive set')
console.log('deflake guard: all runs passed')
