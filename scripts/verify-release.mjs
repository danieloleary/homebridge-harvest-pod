import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const registry = 'https://registry.npmjs.org'
const name = 'homebridge-harvest-pod'
const artifacts = fileURLToPath(new URL('../.local-build/', import.meta.url))

function runNpm(args, cwd) {
  return spawnSync('npm', args, { cwd, encoding: 'utf8', timeout: 120_000 })
}

function readJson(text, description) {
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(description + ' returned unreadable JSON.')
  }
}

export function verifyRelease(version, approvedIntegrity, npm = runNpm) {
  if (!/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(version ?? '')) {
    throw new Error('Give me the expected stable release version, in major.minor.patch format.')
  }

  if (!/^sha512-[A-Za-z0-9+/]{86}==$/.test(approvedIntegrity ?? '')
    || Buffer.from(approvedIntegrity.slice(7), 'base64').toString('base64') !== approvedIntegrity.slice(7)) {
    throw new Error('Supply the approved local archive SHA-512 integrity (sha512- followed by base64).')
  }

  const spec = name + '@' + version
  const filename = name + '-' + version + '.tgz'
  const tarball = registry + '/' + name + '/-/' + filename
  mkdirSync(artifacts, { recursive: true, mode: 0o700 })
  const cwd = mkdtempSync(join(artifacts, 'release-'))

  function run(args, description, cache = 'lookup-cache') {
    const result = npm([
      ...args, '--registry=' + registry, '--cache=' + join(cwd, cache),
      '--userconfig=' + join(cwd, 'user.npmrc'), '--globalconfig=' + join(cwd, 'global.npmrc'),
      '--offline=false', '--prefer-online', '--no-update-notifier',
    ], cwd)
    // npm output can contain request details. Keep failure messages to the named check.
    if (result.status !== 0) throw new Error(description + ' failed.')
    return result.stdout
  }

  function readLatest() {
    const lookup = 'The npm registry lookup'
    const metadata = readJson(run([
      'view', name + '@latest', 'version', 'dist.integrity', 'dist.tarball', '--json',
    ], lookup), lookup)
    if (metadata?.version !== version) {
      throw new Error('The npm latest tag does not point to ' + spec + '.')
    }
    const integrity = metadata['dist.integrity']
    if (metadata['dist.tarball'] !== tarball || !/^sha512-[A-Za-z0-9+/]{86}==$/.test(integrity ?? '')) {
      throw new Error('The npm registry did not return the expected tarball URL and SHA-512 integrity.')
    }
    if (integrity !== approvedIntegrity) {
      throw new Error('Registry integrity differs from the approved local archive.')
    }
    return integrity
  }

  try {
    const integrity = readLatest()
    run(['pack', spec, '--ignore-scripts', '--dry-run=false', '--pack-destination=' + cwd],
      'Downloading the npm tarball')
    const downloaded = 'sha512-' + createHash('sha512').update(readFileSync(join(cwd, filename))).digest('base64')
    if (downloaded !== integrity) throw new Error('The downloaded tarball does not match npm integrity.')

    // A separate cache forces the consumer to install by exact registry spec.
    writeFileSync(join(cwd, 'package.json'), '{"name":"harvest-release-check","private":true}\n')
    run([
      'install', spec, '--ignore-scripts', '--engine-strict', '--save', '--save-exact',
      '--package-lock', '--no-audit', '--no-fund', '--global=false', '--dry-run=false',
    ], 'The clean npm install', 'install-cache')
    const installedPath = 'node_modules/' + name
    const installed = readJson(readFileSync(join(cwd, installedPath, 'package.json'), 'utf8'), 'The installed manifest')
    const lock = readJson(readFileSync(join(cwd, 'package-lock.json'), 'utf8'), 'The npm install receipt')
    const locked = lock?.packages?.[installedPath]
    if (installed?.name !== name || installed.version !== version || locked?.version !== version
      || locked.resolved !== tarball || locked.integrity !== integrity) {
      throw new Error('The installed package and npm receipt do not match the verified release.')
    }

    // Confirm latest again before calling the version current.
    if (readLatest() !== integrity) throw new Error('The npm release integrity changed during verification.')
    return { status: 'current', name, version, tarball, integrity, approvedIntegrity, checkedAt: new Date().toISOString() }
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(verifyRelease(process.argv[2], process.argv[3]), null, 2))
  } catch (error) {
    console.error('I could not verify this release. ' + error.message)
    process.exitCode = 1
  }
}
