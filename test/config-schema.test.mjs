import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { pollInterval } from '../packages/homebridge/polling.mjs'
import { transportMode } from '../packages/core/index.mjs'

const { customUi, schema, layout } = JSON.parse(readFileSync(
  new URL('../packages/homebridge/config.schema.json', import.meta.url), 'utf8'))

test('settings schema keeps connection choices visible and every optional field grouped', () => {
  assert.equal(customUi, true)
  assert.deepEqual(layout.slice(0, 5).map(item => item.key ?? item), ['transport', 'host', 'podAppPassword', 'podUsername', 'dbPath'])
  for (const [model, direct] of [[{}, true], [{ transport: 'native' }, true], [{ transport: 'native', dbPath: '/example.db' }, true],
    [{ transport: 'logger-db' }, false], [{ dbPath: '/example.db' }, false]]) {
    const visible = layout.slice(1, 5).map(item => !item.condition || Function('model', item.condition.functionBody)(model))
    assert.deepEqual(visible, [true, true, direct, !direct || Boolean(model.dbPath)])
  }
  assert.equal(schema.properties.podAppPassword.format, 'password')
  assert.equal(layout[2].type, 'password')
  assert.ok(!schema.required?.includes('podAppPassword'))
  assert.equal(schema.properties.host.type, 'string')
  assert.ok(!schema.required?.includes('host'))
  assert.equal(schema.properties.host.minLength ?? 0, 0)
  const sections = layout.slice(5)
  assert.deepEqual(sections.map(section => section.title), ['Local app, agents, and Siri', 'Advanced'])
  assert.ok(sections.every(section => section.expandable && !section.expanded))
  const keys = [...layout.slice(0, 5), ...sections.flatMap(section => section.items)].map(item => item.key ?? item)
  assert.deepEqual(keys.sort(), Object.keys(schema.properties).sort())
  const token = sections[0].items.find(item => item.key === 'agentToken')
  assert.equal(token.type, 'password')
})

test('schema retains safe defaults and matching legacy transport and interval behavior', () => {
  const defaults = Object.fromEntries(Object.entries(schema.properties)
    .filter(([, property]) => Object.hasOwn(property, 'default'))
    .map(([key, property]) => [key, property.default]))
  assert.deepEqual(defaults, {
    name: 'Harvest Pod', pollIntervalSeconds: 300, listenerEnabled: false,
    listenerAddress: '127.0.0.1', listenerPort: 8932, galPerShower: 10, galPerBath: 30,
  })
  assert.equal(transportMode({}), 'native')
  assert.equal(transportMode({ dbPath: '/example.db' }), 'logger-db')
  assert.equal(pollInterval(), defaults.pollIntervalSeconds)
  assert.equal(pollInterval(60), defaults.pollIntervalSeconds)
})
