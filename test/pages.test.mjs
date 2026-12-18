import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { parse } from 'yaml'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
function metadata(path) {
  const header = read(path).match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/)
  assert.ok(header, path)
  return parse(header[1])
}

test('Pages documents have distinct titles and descriptions for the sitemap', () => {
  // Jekyll also renders Markdown without front matter, but the sitemap needs a description.
  const titles = new Set()
  const descriptions = new Set()
  for (const path of globSync('docs/**/*.md', { cwd: new URL('../', import.meta.url) })) {
    const { title, description } = metadata(path)
    assert.ok(title?.trim() && !titles.has(title), path)
    assert.ok(description?.trim() && !descriptions.has(description), path)
    titles.add(title)
    descriptions.add(description)
  }
  assert.ok(titles.size > 0)
})

test('README links and owner answers match the Pages source', () => {
  const site = parse(read('docs/_config.yml'))
  const readme = read('README.md').replace(/\s+/g, ' ')
  assert.ok(readme.includes('href="' + site.publisher_url + '"'))
  for (const route of ['/', '/demo.html']) {
    assert.ok(readme.includes('](' + site.url + site.baseurl + route + ')'))
  }
  for (const { question, answer } of metadata('docs/index.md').faq) {
    assert.ok(readme.includes('### ' + question + ' ' + answer), question)
  }
  const demo = metadata('docs/demo.md')
  assert.match(demo.title, /synthetic/i)
  assert.match(demo.description, /synthetic/i)
})
