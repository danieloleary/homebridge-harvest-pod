import { pathToFileURL } from 'node:url'
import questions from './questions.json' with { type: 'json' }

export const questionTime = Date.parse('2026-01-12T18:30:00-08:00')
export const corpus = Object.entries(questions).flatMap(([tool, cases]) =>
  cases.map((entry, index) => ({ id: `${tool}/${index + 1}`, tool, ...entry })))

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(JSON.stringify(corpus, null, 2) + '\n')
}
