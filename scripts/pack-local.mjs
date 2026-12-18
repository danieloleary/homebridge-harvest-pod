import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const readJson = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'))
const writeJson = (path, value) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`)

export const packInventory = readJson('scripts/pack-inventory.json')

export function stagePackage(destination) {
  const manifest = readJson('packages/homebridge/package.json')
  const mcp = readJson('packages/mcp/package.json')
  const schema = readJson('packages/homebridge/config.schema.json')
  schema.customUiPath = 'packages/homebridge/homebridge-ui'
  mkdirSync(destination, { recursive: true })
  // The reviewed inventory is the complete package allowlist. The root
  // manifest and UI schema are generated from their workspace sources.
  for (const file of packInventory) {
    if (file === 'package.json' || file === 'config.schema.json') continue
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
    const [receipt] = JSON.parse(result.stdout)
    const actual = receipt.files.map(file => file.path).sort()
    if (JSON.stringify(actual) !== JSON.stringify(packInventory)) {
      throw new Error('npm archive inventory differs from scripts/pack-inventory.json.')
    }
    console.log(result.stdout.trim())
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}
