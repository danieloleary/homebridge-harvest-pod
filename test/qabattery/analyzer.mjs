import { toolDefinitions } from '../../packages/mcp/index.mjs'
import { adversarialCounts } from './adversarial.mjs'
import { checkAgreement } from './agreement.mjs'

export const rules = {
  utc: 'UTC in speech',
  precision: 'Two or more decimal places',
  sentence: 'Missing or overlong sentence',
  agreement: 'Figures disagree across surfaces',
  unavailable: 'Unavailable answer hides a limit or claims a figure',
  raw: 'Raw field, JSON, or unit in speech',
  age: 'Raw seconds or age field in speech',
  whole: 'Fractional percent or gallons',
  intent: 'Adversarial case expectation',
}

const machineFields = new Set(['age_seconds'])
function addSchemaFields(schema) {
  for (const [key, value] of Object.entries(schema.properties ?? {})) {
    if (key.includes('_') || /[a-z][A-Z]/.test(key)) machineFields.add(key)
    addSchemaFields(value)
  }
  for (const option of schema.anyOf ?? []) addSchemaFields(option)
  if (schema.items) addSchemaFields(schema.items)
}
for (const tool of toolDefinitions) addSchemaFields(tool.outputSchema)

const number = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?`
const rawSeconds = new RegExp(String.raw`\b(${number})\s*(?:s|secs?|seconds?)\b`, 'gi')
const agePart = String.raw`\d+\s+(?:days?|hours?|minutes?|seconds?)`
const explicitAge = new RegExp(String.raw`\b${agePart}(?:,?\s+(?:and\s+)?${agePart})*\s+(?:old|ago)\b`, 'gi')
const limits = /\b(?:can['’]t|couldn['’]t|don['’]t|haven['’]t|need|unavailable|unknown|disagree|stale|expired|insufficient|no (?:current|wait|usable|readings?))\b/i
const rawProse = /\b(?:null|undefined|NaN|Infinity|US gallons equivalent|equivalent US gallons|liters equivalent)\b|[{}]|\[\s*(?:["{\d\]]|null\b)|"[\w-]+"\s*:|\b\d{4}-\d\d-\d\dT\d\d:\d\d/iu
const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' })

function* sentenceFields(value, path = '') {
  if (!value || typeof value !== 'object') return
  for (const [key, item] of Object.entries(value)) {
    const field = path ? `${path}.${key}` : key
    if (key === 'sentence' || key.endsWith('_sentence') || key.endsWith('Sentence')) {
      yield { field, text: item, unavailable: key === 'sentence' && value.availability === 'unavailable' ? value : null }
    } else yield* sentenceFields(item, field)
  }
}

// Age, input bounds, stated health guidance, and how much evidence is missing
// don't claim a current reading. Match their context before stripping digits.
function unavailableFigures(text, scope) {
  const clauses = [...segmenter.segment(text)].map(({ segment }) => segment.trim())
  const evidence = clauses.filter(clause => {
    if (/^To (?:help control Legionella|reduce scalding risk),/i.test(clause)) return false
    if (scope.reason === 'invalid_arguments' && /^(?:I need|I can also take)\b.*\b(?:between|from)\s+[\d,]+\s+(?:and|to)\s+[\d,]+/i.test(clause)) return false
    if (scope.reason === 'history_limit' && /\bup to \d+ days at a time\b/i.test(clause)) return false
    if (scope.reason === 'insufficient_evening_history' && /\bevenings with enough readings\b/i.test(clause)) return false
    if (scope.observed_peak && /\b(?:observed|elapsed) peak minutes\b/i.test(clause)) return false
    return true
  }).join(' ').replace(explicitAge, '').replace(/\bEV2-A\b/g, '')
  return /\d|\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:percent|gallons?|watts?|degrees?|showers?|baths?)\b/i.test(evidence)
}

export function scoreAnswer(entry, state, { answer, isError }, surfaces) {
  const violations = []
  const flag = (rule, field, text, detail) => violations.push({ rule, field, text, detail })
  const fields = [...sentenceFields(answer)]
  if (!Object.hasOwn(answer, 'sentence')) fields.unshift({ field: 'sentence', text: null })
  for (const { field, text, unavailable } of fields) {
    const note = (rule, detail) => flag(rule, field, text, detail)
    if (typeof text !== 'string' || !/\p{L}/u.test(text)) {
      note('sentence', 'Expected a non-empty sentence')
      continue
    }
    const words = text.trim().split(/\s+/u).length
    if (words >= 60) note('sentence', `${words} words, expected fewer than 60`)
    if (/\bUTC\b/i.test(text)) note('utc', 'Spoken time should use Pacific time')
    if (/(?:\d|(?<![\w.]))\.\d{2,}/u.test(text)) note('precision', 'Round human-facing numbers to at most one decimal')
    if (/\.\d+\s*(?:%|percent\b|gallons?\b(?!\s+per\b))/i.test(text)) note('whole', 'Use whole percent and whole gallons')
    const raw = text.match(/\b\w+\b/g)?.find(word => machineFields.has(word)) ?? text.match(rawProse)?.[0]
    if (raw) note('raw', `Raw text ${JSON.stringify(raw)}`)
    if (/\b(?:ageSeconds|age_seconds)\b/i.test(text) || [...text.matchAll(rawSeconds)].some(match => Number(match[1].replaceAll(',', '')) > 120)) {
      note('age', 'Use words or minutes for age instead of a raw field or seconds')
    }
    if (unavailable && (!limits.test(text) || unavailableFigures(text, unavailable))) {
      note('unavailable', 'State what is unavailable without giving an unsupported figure')
    }
  }
  checkAgreement(entry.tool, answer, surfaces, (field, detail, text = answer.sentence ?? null) => flag('agreement', field, text, detail))
  return {
    ...entry, state, sentence: answer.sentence ?? null, availability: answer.availability ?? null,
    status: answer.status ?? null, reason: answer.reason ?? null, isError, sentenceFields: fields.length, violations,
  }
}

export function countsFor(rows) {
  const byRule = Object.fromEntries(Object.keys(rules).map(rule => [rule, 0]))
  const byTool = {}
  let answersWithViolations = 0
  for (const row of rows) {
    const tool = byTool[row.tool] ??= { scored: 0, flagged: 0, toolErrors: 0, byRule: {} }
    tool.scored++
    if (row.isError) tool.toolErrors++
    const found = new Set(row.violations.map(({ rule }) => rule))
    for (const rule of found) {
      byRule[rule] = (byRule[rule] ?? 0) + 1
      tool.byRule[rule] = (tool.byRule[rule] ?? 0) + 1
    }
    if (found.size) {
      answersWithViolations++
      tool.flagged++
    }
  }
  return {
    questions: new Set(rows.map(({ question }) => question)).size, answers: rows.length, answersWithViolations,
    sentenceFields: rows.reduce((total, row) => total + row.sentenceFields, 0), byRule, byTool,
    adversarial: adversarialCounts(rows),
  }
}
