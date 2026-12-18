import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { verifyRelease } from '../scripts/verify-release.mjs'

const name = 'homebridge-harvest-pod'
const version = '9.8.7'
const filename = name + '-' + version + '.tgz'
const registry = 'https://registry.npmjs.org'
const tarball = registry + '/' + name + '/-/' + filename
const bytes = 'synthetic npm archive bytes'
const integrity = 'sha512-' + createHash('sha512').update(bytes).digest('base64')

function fixture({
  latest = version, finalLatest = latest, advertised = integrity, archive = bytes,
  installStatus = 0, installed = version, resolved = tarball, installedIntegrity = integrity,
} = {}) {
  const calls = []
  let workspace
  let lookups = 0
  return {
    calls,
    get workspace() { return workspace },
    npm(args, cwd) {
      workspace = cwd
      const [command, spec] = args
      calls.push(command)
      assert.ok(args.includes('--registry=' + registry))
      assert.ok(args.includes('--offline=false'))
      if (command === 'view') {
        assert.equal(spec, name + '@latest')
        const metadata = { version: lookups++ === 0 ? latest : finalLatest, 'dist.tarball': tarball, 'dist.integrity': advertised }
        return { status: 0, stdout: JSON.stringify(metadata) }
      }
      assert.equal(spec, name + '@' + version)
      assert.ok(args.includes('--ignore-scripts'))
      if (command === 'pack') {
        assert.ok(args.includes('--cache=' + join(cwd, 'lookup-cache')))
        writeFileSync(join(cwd, filename), archive)
        return { status: 0 }
      }
      assert.equal(command, 'install')
      assert.ok(args.includes('--cache=' + join(cwd, 'install-cache')))
      assert.ok(args.includes('--package-lock'))
      if (installStatus !== 0) return { status: installStatus }

      const path = 'node_modules/' + name
      mkdirSync(join(cwd, path), { recursive: true })
      writeFileSync(join(cwd, path, 'package.json'), JSON.stringify({ name, version: installed }))
      const packages = { [path]: { version, resolved, integrity: installedIntegrity } }
      writeFileSync(join(cwd, 'package-lock.json'), JSON.stringify({ packages }))
      return { status: 0 }
    },
  }
}

test('the release gate calls a release current only after approved digest and npm checks', () => {
  const { npm, calls } = fixture()
  const { checkedAt, ...result } = verifyRelease(version, integrity, npm)
  assert.deepEqual(result, { status: 'current', name, version, tarball, integrity, approvedIntegrity: integrity })
  assert.equal(checkedAt, new Date(checkedAt).toISOString())
  assert.deepEqual(calls, ['view', 'pack', 'install', 'view'])
})

const receiptFailure = /installed package and npm receipt/
const cases = [
  ['the latest tag points elsewhere', { latest: '9.8.6' }, /latest tag/, ['view']],
  ['integrity is missing', { advertised: null }, /SHA-512 integrity/, ['view']],
  ['the archive bytes differ', { archive: 'different fixture bytes' }, /does not match npm integrity/, ['view', 'pack']],
  ['npm cannot install', { installStatus: 1 }, /clean npm install failed/, ['view', 'pack', 'install']],
  ['the installed version differs', { installed: '9.8.6' }, receiptFailure, ['view', 'pack', 'install']],
  ['the lockfile source differs', { resolved: 'file:fixture.tgz' }, receiptFailure, ['view', 'pack', 'install']],
  ['the lockfile integrity differs', { installedIntegrity: 'different' }, receiptFailure, ['view', 'pack', 'install']],
  ['the latest tag moves during the check', { finalLatest: '9.8.8' }, /latest tag/, ['view', 'pack', 'install', 'view']],
]

for (const [label, overrides, message, calls] of cases) {
  test('the release gate stops when ' + label, () => {
    const stub = fixture(overrides)
    assert.throws(() => verifyRelease(version, integrity, stub.npm), message)
    assert.deepEqual(stub.calls, calls)
    assert.equal(existsSync(stub.workspace), false)
  })
}


test('a self-consistent but unapproved npm archive cannot become current', () => {
  const unapproved = 'other synthetic archive'
  const advertised = 'sha512-' + createHash('sha512').update(unapproved).digest('base64')
  const stub = fixture({ archive: unapproved, advertised, installedIntegrity: advertised })
  assert.throws(() => verifyRelease(version, integrity, stub.npm), /differs from the approved local archive/)
  assert.deepEqual(stub.calls, ['view'])
  assert.equal(existsSync(stub.workspace), false)
})

test('the approved digest is mandatory and validated before registry access', () => {
  for (const value of [undefined, '', 'sha256-invalid', 'sha512-invalid']) {
    const stub = fixture()
    assert.throws(() => verifyRelease(version, value, stub.npm), /approved local archive SHA-512/)
    assert.deepEqual(stub.calls, [])
  }
})
