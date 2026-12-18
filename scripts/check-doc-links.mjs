import { readFileSync, readdirSync, statSync } from 'node:fs'
import { extname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import GithubSlugger from 'github-slugger'
import { marked } from 'marked'
import { parseFragment } from 'parse5'
import { parse as parseYaml } from 'yaml'

const repository = new URL('https://github.com/danieloleary/homebridge-harvest-pod')
const site = new URL('https://danieloleary.github.io/homebridge-harvest-pod')
const local = 'https://repository.invalid'
const chooser = '.github/ISSUE_TEMPLATE/config.yml'
const guides = [
  'README.md', 'AGENTS.md', 'CONTRIBUTING.md', 'MAINTENANCE.md', 'SECURITY.md',
  'llms.txt', 'docs/llms.txt', 'packages/fake-pod/README.md',
]
const githubServiceRoutes = new Set(['/issues', '/releases', '/security/advisories/new'])
const githubVersionRelease = /^\/(?:releases\/tag|tree)\/v\d+\.\d+\.\d+$/
const githubServiceRoutes = new Set(['/issues', '/discussions', '/releases', '/security/advisories/new'])
const githubVersionRelease = /^\/releases\/tag\/v\d+\.\d+\.\d+$/
const githubActionsRun = /^\/actions\/runs\/\d+(?:\/job\/\d+)?$/

function* descendants(node) {
  for (const child of node.childNodes ?? []) {
    yield child
    yield* descendants(child)
  }
}

function readDocument(source, format) {
  // Render Markdown first so references and inline markup work, and examples
  // in code spans and fences can't become links or headings.
  const body = source.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '')
  const html = format === '.html' ? source : marked.parse(body)
  const slugs = new GithubSlugger()
  const anchors = new Set()
  const links = []
  for (const node of descendants(parseFragment(html))) {
    if (!node.tagName) continue
    for (const { name, value } of node.attrs) {
      if (['href', 'src', 'poster'].includes(name)) links.push(value)
      if (name === 'id' || (name === 'name' && node.tagName === 'a')) anchors.add(value)
    }
    if (format !== '.html' && /^h[1-6]$/.test(node.tagName)) {
      const heading = [...descendants(node)].map(({ value }) => value ?? '').join('')
      anchors.add(slugs.slug(heading))
    }
  }
  return { anchors, links }
}

function routeWithin(url, base) {
  if (url.origin !== base.origin) return null
  if (url.pathname === base.pathname) return ''
  if (!url.pathname.startsWith(base.pathname + '/')) return null
  return decodeURIComponent(url.pathname.slice(base.pathname.length))
}

function destination(source, link) {
  const base = new URL(source.split(sep).map(encodeURIComponent).join('/'), local)
  const url = new URL(link, base)
  const fragment = url.hash.slice(1)
  const repoRoute = routeWithin(url, repository)
  if (repoRoute !== null) {
    const route = repoRoute.replace(/\/$/, '')
    if (route === '') return { path: 'README.md', fragment }
    const revisionPath = route.match(/^\/(?:blob|tree)\/main\/(.+)$/)
    if (revisionPath) return { path: revisionPath[1], fragment }
    // These GitHub service pages have no file in the checkout.
    if (!fragment && (githubServiceRoutes.has(route) || githubVersionRelease.test(route) || githubActionsRun.test(route))) return {}
    throw new Error('unknown repository URL')
  }
  const siteRoute = routeWithin(url, site)
  if (siteRoute !== null) return { path: 'docs/' + siteRoute.replace(/^\//, ''), fragment, pages: true }
  if (url.origin === local) {
    return { path: decodeURIComponent(url.pathname.slice(1)), fragment, pages: source.startsWith('docs' + sep) }
  }
  return null
}

function findFile(root, { path, pages }) {
  if (statSync(join(root, path), { throwIfNoEntry: false })?.isDirectory()) {
    path = join(path, pages ? 'index.html' : 'README.md')
  }
  // GitHub Pages renders guide sources as .html, leaving static assets as-is.
  if (pages && path.endsWith('.html') && !statSync(join(root, path), { throwIfNoEntry: false })) {
    path = path.replace(/\.html$/, '.md')
  }
  return statSync(join(root, path), { throwIfNoEntry: false })?.isFile() ? path : null
}

export function checkDocLinks(root) {
  const docs = readdirSync(join(root, 'docs'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => relative(root, join(entry.parentPath, entry.name)))
  const rootDocs = readdirSync(root).filter(name => name.endsWith('.md') && !guides.includes(name))
  const sources = [...guides, ...rootDocs.sort(), ...docs.sort()]
  const docs = ['docs', 'community'].flatMap((directory) =>
    readdirSync(join(root, directory), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
      .map((entry) => relative(root, join(entry.parentPath, entry.name))))
  const sources = [...guides, ...docs.sort()]
  const documents = new Map()
  function document(path) {
    if (!documents.has(path)) {
      documents.set(path, readDocument(readFileSync(join(root, path), 'utf8'), extname(path)))
    }
    return documents.get(path)
  }
  const config = parseYaml(readFileSync(join(root, chooser), 'utf8'))
  const linkGroups = [
    [chooser, (config.contact_links ?? []).map(({ url }) => url)],
    ...sources.map((source) => [source, document(source).links]),
  ]
  const problems = []
  let checked = 0
  for (const [source, links] of linkGroups) {
    for (const link of links) {
      try {
        const target = destination(source, link)
        if (!target) continue
        checked++
        if (target.path === undefined) continue
        const targetPath = relative(root, resolve(root, target.path))
        if (targetPath === '..' || targetPath.startsWith('..' + sep)) {
          throw new Error('target is outside the repository')
        }
        const path = findFile(root, { ...target, path: targetPath })
        if (!path) throw new Error(`missing target ${target.path}`)
        const anchor = decodeURIComponent(target.fragment)
        if (anchor && !document(path).anchors.has(anchor)) {
          throw new Error(`missing anchor #${anchor} in ${path}`)
        }
      } catch (error) {
        problems.push(`${source} → ${link} (${error.message})`)
      }
    }
  }
  return { checked, problems }
}

if (import.meta.main) {
  const { checked, problems } = checkDocLinks(fileURLToPath(new URL('..', import.meta.url)))
  if (problems.length) {
    console.error(problems.join('\n'))
    process.exitCode = 1
  } else {
    console.log(`Checked ${checked} internal documentation links.`)
  }
}
