import { readFileSync, readdirSync } from 'node:fs'
import { siteTokenStyles } from './site-tokens.mjs'
import { toolDefinitions } from '../packages/mcp/catalog.mjs'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const { version } = JSON.parse(read('packages/homebridge/package.json'))
const names = toolDefinitions.map(tool => tool.name)
const count = names.length
const summary = `Harvest Pod for Homebridge v${version} · ${count} read-only MCP tools`
const problems = []
function check(ok, path, expected) {
  if (!ok) problems.push(`${path} — expected ${expected}`)
}

check(JSON.parse(read('package-lock.json')).packages['packages/homebridge'].version === version,
  'package-lock.json', version)
const releases = [...read('CHANGELOG.md').matchAll(/^## (\d+\.\d+\.\d+)\b/gm)].map(([, release]) => release)
check(releases[0] === version, 'CHANGELOG.md', version)
check(new Set(releases).size === releases.length, 'CHANGELOG.md', 'one entry per published version')
check(new Set(names).size === count && toolDefinitions.every(t => t.annotations?.readOnlyHint),
  'packages/mcp/catalog.mjs', 'distinct, read-only tools')

// The README owns public copy. Evidence and past releases keep their original versions.
const readme = read('README.md')
const tagline = readme.match(/<p align="center">(Harvest for Humans\.[^<]+)<\/p>/)?.[1]
const wedge = readme.match(/^\*\*(The unofficial UI for Harvest[^*]+)\*\*$/m)?.[1]
const thanks = readme.match(/^\[Thank you, [^\]]+\].*$/m)?.[0]
const chat = 'https://harv.superdanno.chatgpt.site/'
const demo = 'https://danieloleary.github.io/homebridge-harvest-pod/demo.html'
// Candidate links are intended destinations. Publication checks read them back separately.
check(readme.includes('https://github.com/danieloleary/homebridge-harvest-pod/releases/tag/v' + version + ')'),
  'README.md', 'candidate release notes URL for ' + version)
check(wedge?.endsWith('Harv.'), 'README.md', 'canonical Harv name')
check(thanks?.includes('](https://www.harvest-thermal.com/)'), 'README.md', 'Harvest Thermal link')
for (const path of ['README.md', 'docs/index.md', 'docs/demo.md', 'llms.txt', 'docs/llms.txt']) {
  const text = read(path)
  const demoParagraph = text.split('\n\n').find(section => section.includes(chat))
  check(/synthetic/i.test(demoParagraph ?? ''), path, 'synthetic demo disclosure')
  check(text.includes('Household enrollment is closed.') && text.includes('CONNECT-YOUR-AGENT.md#chatgpt-sites-and-muse-spaces'),
    path, 'closed household enrollment and synthetic builder guide')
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
check(read('docs/assets/tokens.css') === siteTokenStyles, 'docs/assets/tokens.css', 'generated design tokens (node scripts/site-tokens.mjs)')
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

// Every current guide should be reachable from the Pages index.
const docsIndex = read('docs/index.md')
for (const file of readdirSync(new URL('../docs/', import.meta.url))) {
  if (file.endsWith('.md') && file !== 'index.md') {
    const html = file.replace(/\.md$/, '.html')
    check(docsIndex.includes(file + ')') || docsIndex.includes(html + ')'), 'docs/index.md', file)
  }
}

const catalog = 'docs/HARVEST-POD-MCP-CATALOG.md'
const shipped = read(catalog).split('### Proposed questions')[0]
const rows = [...shipped.matchAll(/^\| ".*" \| (\w+) \|$/gm)].map(match => match[1])
check(rows.length === count && names.every(name => rows.includes(name)), catalog, `${count} registered tools in the owner question table`)
check(shipped.includes(`Each of the ${count} read-only MCP tools`), catalog, `${count} tools`)
check(read('QUESTION-CENSUS.md').includes(`${count}-tool catalog`), 'QUESTION-CENSUS.md', `${count} tools`)

const index = read('docs/reports/index.md')
for (const file of readdirSync(new URL('..', import.meta.url))) {
  if (file.endsWith('-REPORT.md')) check(index.includes('/' + file + ')'), 'docs/reports/index.md', file)
}
if (problems.length) {
  console.error(problems.join('\n'))
  process.exitCode = 1
} else {
  console.log(summary + ' (candidate copy, zero consistency diagnostics)')
}
