import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { countsFor } from './analyzer.mjs'

export function writeScores(directory, rows) {
  mkdirSync(directory, { recursive: true })
  const summary = countsFor(rows)
  const header = ['ID', 'Question', 'State', 'Tool', 'Rules flagged', 'Main sentence']
  const escape = value => String(value ?? '').replaceAll('\t', '\\t').replaceAll('\n', '\\n').replaceAll('\r', '\\r')
  const table = rows.map(row => [
    row.id, row.question, row.state, row.tool, [...new Set(row.violations.map(({ rule }) => rule))].join(', '), row.sentence,
  ].map(escape).join('\t'))
  writeFileSync(join(directory, 'scores.tsv'), [header.join('\t'), ...table, ''].join('\n'))
  writeFileSync(join(directory, 'scores.json'), JSON.stringify({ summary, rows }, null, 2) + '\n')
}
