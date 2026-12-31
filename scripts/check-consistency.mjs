import { readFileSync, readdirSync } from 'node:fs'
import { toolDefinitions } from '../packages/mcp/tools.mjs'
import { packageMetadataProblems } from './pack-local.mjs'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const manifest = JSON.parse(read('packages/homebridge/package.json'))
const { version } = manifest
const names = toolDefinitions.map(tool => tool.name)
const count = names.length
const summary = `Harvest Pod for Homebridge v${version} · ${count} read-only MCP tools`
const problems = packageMetadataProblems(JSON.parse(read('package.json')), manifest, JSON.parse(read('package-lock.json')))
function check(ok, path, expected) {
  if (!ok) problems.push(`${path} — expected ${expected}`)
}

// Staged maintenance belongs in an optional leading Unreleased section.
// The next heading must still identify the current package version.
const changelogHeadings = [...read('CHANGELOG.md').matchAll(/^## (\S+)/gm)].map(([, heading]) => heading)
check(changelogHeadings[changelogHeadings[0] === 'Unreleased' ? 1 : 0] === version, 'CHANGELOG.md', version)
check(new Set(names).size === count && toolDefinitions.every(t => t.annotations?.readOnlyHint),
  'packages/mcp/tools.mjs', 'distinct, read-only tools')

// The README owns public copy. Evidence and past releases keep their original versions.
const readme = read('README.md')
check(readme.includes('href="https://olearygood.com/"'), 'README.md', 'publisher link')
const tagline = readme.match(/<p align="center">(Harvest for Humans\.[^<]+)<\/p>/)?.[1]
const wedge = readme.match(/^\*\*(The unofficial UI for Harvest[^*]+)\*\*$/m)?.[1]
const thanks = readme.match(/^\[Thank you, [^\]]+\].*$/m)?.[0]
const chat = 'https://harv.superdanno.chatgpt.site/'
const demo = 'https://danieloleary.github.io/homebridge-harvest-pod/demo.html'
// Candidate links are intended destinations. Publication checks read them back separately.
check(readme.includes('https://github.com/danieloleary/homebridge-harvest-pod/releases/tag/v' + version + ')'),
  'README.md', 'candidate release notes URL for ' + version)
check(thanks?.includes('](https://www.harvest-thermal.com/)'), 'README.md', 'Harvest Thermal link')
for (const path of ['README.md', 'docs/index.md', 'docs/demo.md', 'llms.txt', 'docs/llms.txt']) {
  const text = read(path)
  check(text.includes('Harvest Thermal does not sponsor or endorse it.'), path, 'independence disclaimer')
  const demoParagraph = text.split('\n\n').find(section => section.includes(chat))
  check(/synthetic/i.test(demoParagraph ?? ''), path, 'synthetic demo disclosure')
  check(text.split('\n').includes(summary), path, summary)
  for (const [, number] of text.matchAll(/\bv(\d+\.\d+\.\d+)\b/g)) {
    check(number === version, path, `v${version}, found v${number}`)
  }
  check(text.includes(`](${chat})`), path, chat)
  if (path !== 'docs/demo.md') check(text.includes(`](${demo})`), path, demo)
  if (path.endsWith('.md')) {
    check(tagline && text.includes(tagline), path, 'README tagline and opening question')
    check(wedge && text.includes(wedge), path, 'README demo heading')
    check(thanks && text.includes(thanks), path, 'README acknowledgment')
  }
}
check(read('llms.txt') === read('docs/llms.txt'), 'docs/llms.txt', 'the same content as llms.txt')

// Catch additional, contradictory claims even if the summary still matches.
// The census and verification checklist also contain historical counts.
for (const path of ['README.md', 'llms.txt', ...readdirSync(new URL('../docs/', import.meta.url))
  .filter(file => file.endsWith('.md') && file !== 'HOMEBRIDGE-VERIFICATION.md')
  .map(file => 'docs/' + file)]) {
  for (const [, number] of read(path).matchAll(/\b(\d+)[ -](?:read-only )?(?:MCP |Ask )?tools?\b/gi)) {
    check(Number(number) === count, path, `${count} tools, found ${number}`)
  }
}

// Parse the actual setup snippets offline without expanding any owner environment variables.
const guide = 'docs/CONNECT-YOUR-AGENT.md'
function claudeExample(client) {
  const section = read(guide).split('## Claude ' + client + '\n')[1]?.split('\n## ')[0]
  const block = section?.match(/```json\n([\s\S]*?)\n```/)?.[1]
  return JSON.parse(block ?? '{}').mcpServers?.harvest_pod
}
const desktop = claudeExample('Desktop')
const code = claudeExample('Code')
const endpoint = 'http://127.0.0.1:8932/mcp'
check(desktop?.command === 'npx' && desktop.args?.includes(endpoint)
  && desktop.args.includes('Authorization:${HARVEST_OWNER_AUTHORIZATION}')
  && desktop.env?.HARVEST_OWNER_AUTHORIZATION === 'Bearer <your owner key>', guide, 'Claude Desktop loopback and key placeholder')
check(code?.type === 'http' && code.url === endpoint
  && code.headers?.Authorization === 'Bearer ${HARVEST_OWNER_ACCESS_KEY}', guide, 'Claude Code loopback and key reference')

const catalog = 'docs/HARVEST-POD-MCP-CATALOG.md'
const shipped = read(catalog).split('### Proposed questions')[0]
const rows = [...shipped.matchAll(/^\| ".*" \| (\w+) \|$/gm)].map(match => match[1])
check(rows.length === count && names.every(name => rows.includes(name)), catalog, `${count} registered tools in the owner question table`)
check(shipped.includes(`Each of the ${count} read-only MCP tools`), catalog, `${count} tools`)
const census = 'docs/archive/QUESTION-CENSUS.md'
check(read(census).includes(`${count}-tool catalog`), census, `${count} tools`)

const index = read('docs/reports/index.md')
// Check GitHub links for both Pages reports and the older Jekyll-excluded archive.
for (const directory of ['docs/archive/', 'docs/reports/_archive/']) {
  for (const file of readdirSync(new URL('../' + directory, import.meta.url))) {
    if (file.endsWith('-REPORT.md')) check(index.includes('/main/' + directory + file + ')'), 'docs/reports/index.md', file)
  }
}
if (problems.length) {
  console.error(problems.join('\n'))
  process.exitCode = 1
} else {
  console.log(summary + ' (candidate copy, zero consistency diagnostics)')
}
