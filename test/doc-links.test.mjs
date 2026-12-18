import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { checkDocLinks } from '../scripts/check-doc-links.mjs'
import { scratch } from './support.mjs'

const repoUrl = 'https://github.com/danieloleary/homebridge-harvest-pod'
const siteUrl = 'https://danieloleary.github.io/homebridge-harvest-pod'

test('documentation links resolve against the candidate tree and reject missing files and anchors', (t) => {
  const root = scratch(t)
  function write(path, contents = '') {
    const file = join(root, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, contents)
  }
  const chooser = '.github/ISSUE_TEMPLATE/config.yml'
  const guide = 'docs/nested/guide.md'
  write(chooser, 'contact_links:\n  - url: ' + repoUrl + '#setup\n')
  write('README.md', [
    '# Setup',
    '[Relative](docs/nested/guide.md#café--recovery-1).',
    '[Guide][guide].',
    '[guide]: ' + siteUrl + '/nested/guide.html#caf%C3%A9--recovery',
    '<img src="docs/image.svg" alt="Illustration">',
    '[Discussions](' + repoUrl + '/discussions).',
    '[Issues](' + repoUrl + '/issues).',
    '[Releases](' + repoUrl + '/releases).',
    '[Release notes](' + repoUrl + '/releases/tag/v1.2.3).',
    '[CI run](' + repoUrl + '/actions/runs/123).',
    '[CI job](' + repoUrl + '/actions/runs/123/job/456).',
    '`[Inline](missing.md)`',
    '```md', '## Example', '[Fenced](missing.md)', '```',
  ].join('\n'))
  write(guide, [
    '---', 'title: A sample guide', '---',
    '## Café & `recovery`',
    '## Café & recovery',
    '<a id="custom-target"></a>',
    '[Local](#custom-target).',
    '[Private reporting](' + repoUrl + '/blob/main/SECURITY.md#report-privately).',
  ].join('\n'))
  write('docs/image.svg', '<svg></svg>')
  write('SECURITY.md', '# Report privately')
  for (const path of [
    'AGENTS.md', 'CONTRIBUTING.md', 'MAINTENANCE.md', 'llms.txt',
    'docs/llms.txt', 'packages/fake-pod/README.md',
  ]) write(path)
  write('EXAMPLE-REPORT.md', '[Source](' + repoUrl + '/tree/v1.2.3)')
  write('community/README.md', '[Support](../README.md#setup)')
  assert.deepEqual(checkDocLinks(root), { checked: 14, problems: [] })
  write('community/README.md', '[Broken support](../README.md#removed)')
  write('EXAMPLE-REPORT.md', '[Retired section](README.md#faq)')

  write(chooser, 'contact_links:\n  - url: ' + repoUrl + '#homebridge-onboarding\n')
  write(guide, [
    '[Broken relative path](missing.md).',
    '[Broken rendered anchor](' + siteUrl + '/nested/guide.html#example).',
    '[Fenced headings cannot be targets](../../README.md#example).',
    '[Incorrect release route](' + repoUrl + '/releases/tags/v1.2.3).',
    '[Incomplete version](' + repoUrl + '/releases/tag/v1.2).',
    '[Incorrect job route](' + repoUrl + '/actions/runs/123/jobs/456).',
  ].join('\n'))
  assert.deepEqual(checkDocLinks(root).problems, [
    chooser + ' → ' + repoUrl + '#homebridge-onboarding (missing anchor #homebridge-onboarding in README.md)',
    'README.md → docs/nested/guide.md#caf%C3%A9--recovery-1 (missing anchor #café--recovery-1 in docs/nested/guide.md)',
    'README.md → ' + siteUrl + '/nested/guide.html#caf%C3%A9--recovery (missing anchor #café--recovery in docs/nested/guide.md)',
    'EXAMPLE-REPORT.md → README.md#faq (missing anchor #faq in README.md)',
    'community/README.md → ../README.md#removed (missing anchor #removed in README.md)',
    guide + ' → missing.md (missing target docs/nested/missing.md)',
    guide + ' → ' + siteUrl + '/nested/guide.html#example (missing anchor #example in docs/nested/guide.md)',
    guide + ' → ../../README.md#example (missing anchor #example in README.md)',
    guide + ' → ' + repoUrl + '/releases/tags/v1.2.3 (unknown repository URL)',
    guide + ' → ' + repoUrl + '/releases/tag/v1.2 (unknown repository URL)',
    guide + ' → ' + repoUrl + '/actions/runs/123/jobs/456 (unknown repository URL)',
  ])
})
