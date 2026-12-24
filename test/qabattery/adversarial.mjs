import { isDeepStrictEqual } from 'node:util'
import questions from './adversarial.json' with { type: 'json' }

export const adversarial = questions

export function checkExpectation(expect, answer) {
  const failures = []
  for (const [field, expected] of Object.entries(expect.fields ?? {})) {
    const actual = answer[field] ?? null
    if (!isDeepStrictEqual(actual, expected)) {
      failures.push({ field, detail: `Expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}` })
    }
  }
  const sentence = answer.sentence ?? ''
  if (expect.contains && !new RegExp(expect.contains, 'i').test(sentence)) {
    failures.push({ field: 'sentence', detail: `Missing the wording expected for this case. ${expect.description}` })
  }
  if (expect.excludes && new RegExp(expect.excludes, 'i').test(sentence)) {
    failures.push({ field: 'sentence', detail: `Contains a claim or wording the case excludes. ${expect.description}` })
  }
  return failures.map(failure => ({ rule: 'intent', ...failure, text: answer.sentence ?? null }))
}

export function adversarialCounts(rows) {
  const cases = Map.groupBy(rows.filter(row => row.caseId), row => row.caseId)
  let passed = 0, expectationsMet = 0, answers = 0
  for (const calls of cases.values()) {
    answers += calls.length
    if (calls.every(call => call.violations.length === 0)) passed++
    if (calls.every(call => call.violations.every(({ rule }) => rule !== 'intent'))) expectationsMet++
  }
  return { cases: cases.size, answers, passed, expectationsMet }
}
