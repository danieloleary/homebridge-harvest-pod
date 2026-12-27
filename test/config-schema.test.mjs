import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { pollInterval } from '../packages/homebridge/polling.mjs'
import { transportMode } from '../packages/core/index.mjs'

const { customUi, schema, layout } = JSON.parse(readFileSync(
  new URL('../packages/homebridge/config.schema.json', import.meta.url), 'utf8'))

test('settings schema keeps both connections and the four sections in order', () => {
  assert.equal(customUi, true)
  assert.deepEqual(layout.map(section => section.title), ['Connect to your Pod', 'Your reading', 'Apple Home', 'Advanced'])
  const [connection, , , advanced] = layout
  assert.equal(advanced.expanded, false)
  assert.deepEqual(advanced.items.map(section => section.title), ['Connection help', 'Reading details',
    'Harv and local access', 'Household keys', 'Siri Shortcuts', 'Reading schedule', 'Hot water estimates', 'History for local agents'])
  assert.ok(advanced.items.every(section => section.expandable && !section.expanded))
  const visible = (items, model) => items.flatMap(item => {
    if (item.condition && !Function('model', item.condition.functionBody)(model)) return []
    return item.items ? visible(item.items, model) : [item.key ?? item]
  })
  for (const model of [{}, { transport: 'native' }, { transport: 'native', dbPath: '/example.db' },
    { transport: 'logger-db' }, { dbPath: '/example.db' }]) {
    const direct = transportMode(model) === 'native'
    assert.deepEqual(visible(connection.items, model), ['transport', direct ? 'host' : 'dbPath', 'podAppPassword'])
    assert.deepEqual(visible(advanced.items[0].items, model), [direct ? 'podUsername' : 'host'])
    const keys = visible(layout, { ...model, listenerEnabled: true })
    const hidden = ['name', direct ? 'dbPath' : 'podUsername']
    assert.deepEqual(keys.sort(), Object.keys(schema.properties).filter(key => !hidden.includes(key)).sort())
  }
  assert.equal(schema.properties.podAppPassword.format, 'password')
  assert.equal(connection.items[3].type, 'password')
  assert.equal(connection.items[4].items[0].type, 'password')
  assert.equal(connection.items[4].expanded, false)
  assert.equal(advanced.items[2].items.find(item => item.key === 'agentToken').type, 'password')
  assert.ok(!schema.required?.includes('podAppPassword'))
  assert.equal(schema.properties.host.type, 'string')
  assert.ok(!schema.required?.includes('host'))
  assert.equal(schema.properties.host.minLength ?? 0, 0)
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
