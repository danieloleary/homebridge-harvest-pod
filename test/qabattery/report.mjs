import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { rules } from './analyzer.mjs'
import { scenarios } from './states.mjs'

// Each example selects a captured row. Readback supplies the exact question,
// observed sentence and triggered rules, including after a product fix.
const findings = [
  {
    title: 'Daily and weekly totals use the wrong local dates',
    impact: 'Both queries select UTC calendar boundaries. The Pacific fixture has different draws on either side of those boundaries, so a wording-only change would leave the totals wrong.',
    examples: [['adversarial/pacific-yesterday/1', 'fresh-half'], ['adversarial/pacific-last-week/1', 'fresh-half']],
  },
  {
    title: 'The Friday party question gets tonight’s reserve estimate',
    impact: 'The mapped reply sounds reassuring about a regular evening. It leaves the Friday date and the unknown party demand unaddressed.',
    examples: [['adversarial/party-friday/1', 'fresh-half']],
  },
  {
    title: 'The answer skips the missing tank-top temperature',
    impact: 'The fixture preserves both pipe readings and withdraws the tank-top value. Harv switches to charge and reserve without telling the reader why the requested temperature is absent.',
    examples: [['adversarial/missing-tank-probe/1', 'probe-missing']],
  },
  {
    title: 'The last recharge turns into a description of the usual schedule',
    impact: 'The question asks for a specific observed event. The reply gives a recurring refill window and never addresses when the last refill started.',
    examples: [['adversarial/last-recharge/1', 'fresh-half']],
  },
  {
    title: 'The shower clock speaks UTC',
    impact: 'The spoken 2:15 AM fixture time represents 6:15 pm Pacific on the previous date. The hot-water reply also carries this wording in its nested shower answer.',
    examples: [['shower_in_progress/7', 'shower']],
  },
  {
    title: 'Casual questions run into argument validation',
    impact: 'The six empty-argument questions return tool errors in every state. Guest and laundry replies speak validation limits, and the water history reply asks for a fully specified range.',
    examples: [['adversarial/guest-count-missing/1', 'full'], ['adversarial/laundry-amount-missing/1', 'full'], ['flow_events/1', 'fresh-half']],
    errorExample: true,
  },
  {
    title: 'The pump adds a runtime window starting at midnight UTC',
    impact: 'The reply answers the current pump question, then adds an unrelated clock boundary. The same boundary appears when Harv correctly withholds current pump status for an expired observation.',
    examples: [['heat_pump_state/1', 'fresh-half']],
  },
  {
    title: 'Shower inference leaves the identity question unanswered',
    impact: 'Flow supports a likely shower in this fixture. The response leaves the user to infer whether Harv can identify the person.',
    examples: [['adversarial/identify-shower-user/1', 'shower']],
  },
  {
    title: 'A direct comfort question buries the answer',
    impact: 'The vacation-hold limitation appears after the evening reserve forecast, peak pump runtime and morning energy recap.',
    examples: [['adversarial/vacation-does-not-show-occupancy/1', 'fresh-half']],
  },
  {
    title: 'An unavailable schedule ends with an unexplained zero',
    impact: 'The zero refers to days with usable history. Heard on its own, it leaves the listener to guess what Harv is counting.',
    examples: [['schedule_read/1', 'full']],
  },
  {
    title: 'Spoken numbers keep excess precision',
    impact: 'Fractional charge and gallon totals and extra decimal places make routine readings hard to say out loud. The scoring table shows the same formatting issue in flow, room recovery, cost, reserve plans and learned schedule answers.',
    examples: [['tank_state/3', 'fresh-half'], ['hot_water_running/6', 'shower'], ['cost_truth/10', 'fresh-half']],
  },
]

const directory = process.argv[2] ?? '.local-private/qabattery-23'
const read = filename => readFileSync(join(directory, filename), 'utf8')
const { summary, rows } = JSON.parse(read('scores.json'))
const tests = read('npm-test.log')
const consistency = read('check-consistency.log')
const totalTests = Number(tests.match(/^(?:ℹ|#) tests (\d+)/m)?.[1])
assert.ok(totalTests > 0, 'Read a completed npm test log before rendering the report')
assert.equal(Number(tests.match(/^(?:ℹ|#) pass (\d+)/m)?.[1]), totalTests)
assert.match(tests, /^(?:ℹ|#) fail 0$/m)
assert.match(tests, /^(?:ℹ|#) skipped 0$/m)
assert.match(consistency, /zero consistency diagnostics/)
assert.match(consistency, /Release notes present and complete/)
assert.equal(summary.answers, rows.length)

const format = count => count.toLocaleString('en-US')
const code = value => '`' + value + '`'
const report = [
  '', '## 5. Ranked findings and final verification', '',
  '**NEEDS-OWNER-GATE** for each finding below. The ranked examples come from fixed question-to-tool mappings on isolated fixtures.',
]

let rank = 0
for (const { title, impact, examples, errorExample } of findings) {
  const selected = examples.map(([id, state]) => rows.find(row => row.id === id && row.state === state))
  assert.ok(selected.every(Boolean), `Missing scored example for ${title}`)
  const flagged = selected.filter(row => row.violations.length || (errorExample && row.isError))
  if (!flagged.length) continue
  report.push('', `### ${++rank}. ${title}`, '', impact)
  for (const row of flagged) {
    const broken = [...new Set(row.violations.map(({ rule }) => rules[rule]))]
    if (row.isError) broken.unshift('MCP tool error on a natural question with no arguments')
    report.push('', `**“${row.question}”** (${scenarios[row.state].label}, ${code(row.tool)})`, '',
      '> ' + (row.sentence ?? '[No sentence returned]'), '', `**Rules triggered** ${broken.join(' · ')}.`)
    for (const issue of row.violations.filter(({ rule, field }) => rule === 'intent' && field !== 'sentence')) {
      report.push('', `${code(issue.field)} ${issue.detail}.`)
    }
  }
}

const adv = summary.adversarial
report.push('', '### Verification', '',
  `${code('npm test')} passed ${format(totalTests)} tests with zero failures or skips. ${code('npm run check:consistency')} passed with zero consistency diagnostics and complete release notes.`,
  '[Full test log](qabattery-23/npm-test.log) · [Consistency log](qabattery-23/check-consistency.log)',
  '', 'The scored table has one row per MCP call. The JSON retains the arguments, exact flagged fields and explicit case expectations.',
  '[Scored table](qabattery-23/scores.tsv) · [Scored JSON](qabattery-23/scores.json)',
  '', '### Final counts', '',
  `**${format(summary.questions)} distinct questions** produced **${format(summary.answers)} scored answers** and ${format(summary.sentenceFields)} checked sentence fields. ${format(summary.answersWithViolations)} answers triggered at least one rule. Each rule counts once per answer.`,
  '', '| Rule | Answers flagged |', '| --- | ---: |',
  ...Object.entries(summary.byRule).map(([rule, count]) => `| ${rules[rule]} | ${format(count)} |`),
  '', '| Tool | Scored | Flagged | Tool errors | Flags by rule |', '| --- | ---: | ---: | ---: | --- |',
  ...Object.entries(summary.byTool).map(([tool, counts]) => {
    const flags = Object.entries(counts.byRule).map(([rule, count]) => `${code(rule)} ${count}`).join(', ')
    return `| ${code(tool)} | ${counts.scored} | ${counts.flagged} | ${counts.toolErrors} | ${flags || 'None'} |`
  }),
  '', `**Adversarial pass rate** ${adv.passed}/${adv.cases} (${(100 * adv.passed / adv.cases).toFixed(1)}%) passed every rule. ${adv.expectationsMet}/${adv.cases} met the explicit expectations.`,
)
process.stdout.write(report.join('\n') + '\n')
