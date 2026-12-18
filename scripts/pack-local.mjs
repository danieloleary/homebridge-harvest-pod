import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const readJson = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'))
const writeJson = (path, value) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`)

export function stagePackage(destination) {
  const manifest = readJson('packages/homebridge/package.json')
  const mcp = readJson('packages/mcp/package.json')
  const schema = readJson('packages/homebridge/config.schema.json')
  schema.customUiPath = 'packages/homebridge/homebridge-ui'
  mkdirSync(destination, { recursive: true })
  for (const name of ['core', 'homebridge', 'mcp']) {
    cpSync(join(root, 'packages', name), join(destination, 'packages', name), { recursive: true })
  }
  // Pages uses the full docs tree. Only stage owner references and their assets for npm.
  for (const file of [
    'LICENSE', 'README.md', 'CHANGELOG.md', 'design-tokens.json', 'assets/logo.svg',
    'docs/ACCESSORY-PRESENTATION.md',
    'docs/CONNECT-YOUR-AGENT.md',
    'docs/HOME-ASSISTANT.md',
    'docs/REMOTE-PILOT-15.md',
    'docs/REMOTE-PILOT-PRIVACY.md',
    'docs/PAIRED-WALKTHROUGH.md',
    'docs/images/paired-room.svg',
    'docs/images/paired-stale.svg',
    'docs/SAFETY-AND-FAILURE-MODES.md',
    'docs/SIRI-FAMILY-TEST.md',
    'docs/images/thermal-battery.png',
    'docs/images/harv/harv-model-sheet.png',
  ]) {
    cpSync(join(root, file), join(destination, file))
  }
  writeJson(join(destination, 'config.schema.json'), schema)
  writeJson(join(destination, 'package.json'), {
    ...manifest, main: './packages/homebridge/index.mjs',
    dependencies: { ...manifest.dependencies, ...mcp.dependencies },
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const artifacts = join(root, '.local-build')
  mkdirSync(artifacts, { recursive: true, mode: 0o700 })
  const staging = mkdtempSync(join(artifacts, 'package-'))
  try {
    stagePackage(staging)
    const result = spawnSync('npm', [
      'pack', staging, '--pack-destination', artifacts, '--cache', join(artifacts, 'npm'),
      '--ignore-scripts', '--json', ...process.argv.slice(2),
    ], { cwd: root, encoding: 'utf8' })
    if (result.status !== 0) throw new Error(result.stderr || 'Local packing failed.')
    console.log(result.stdout.trim())
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}
