import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { parseFragment } from 'parse5'
import { bindDemo } from '../docs/assets/demo.js'

test('synthetic demo renders one capped snapshot and withholds estimates when probes disagree', () => {
  const page = readFileSync(new URL('../docs/demo.md', import.meta.url), 'utf8')
  const fragment = parseFragment(page.slice(page.indexOf('<div'), page.indexOf('</script>') + '</script>'.length))
  const card = fragment.childNodes.find(node => node.tagName === 'div')
  const nodes = {}
  const listeners = {}
  function collect(node) {
    const id = node.attrs?.find(attr => attr.name === 'id')?.value
    if (id) {
      nodes[id] = node
      node.addEventListener = (event, listener) => { listeners[id] = { event, listener } }
    }
    return node.value ?? node.childNodes.map(collect).join('')
  }
  const copy = collect(card)
  assert.match(copy, /Synthetic demo/)
  assert.match(copy, /60 gal reserve · 10 per shower · 30 per shared bath/)
  assert.match(copy, /Midnight Pacific after 20 gal/)
  const script = fragment.childNodes.find(node => node.tagName === 'script')
  assert.equal(script.attrs.find(attr => attr.name === 'src').value, 'assets/demo.js')
  assert.equal(script.attrs.find(attr => attr.name === 'type').value, 'module')
  nodes.liquid.style = {}
  nodes.battery.style = new Map()
  nodes.battery.style.setProperty = nodes.battery.style.set
  nodes.battery.dataset = {}
  nodes.jar.dataset = {}
  nodes.charge.value = '79'
  nodes.scenario.value = 'normal'
  bindDemo({ getElementById: id => nodes[id] }, { getItem: () => null, setItem: () => {} })
  assert.equal(nodes.pct.textContent, 79)
  assert.equal(nodes.gal.textContent, '172.9 equivalent gallons')
  assert.equal(nodes.left.textContent, 112.9)
  assert.equal(nodes.temperatures.textContent, 'Tank Temp 146 °F')
  assert.equal(nodes.coast.textContent, 'Reserve intact')
  listeners['temperature-unit'].listener()
  assert.equal(nodes.temperatures.textContent, 'Tank Temp 63.33 °C')
  listeners['temperature-unit'].listener()
  for (let pct = 0; pct <= 100; pct++) {
    nodes.charge.value = String(pct)
    listeners.charge.listener()
    assert.equal(nodes.liquid.style.height, `${pct}%`)
    assert.equal(nodes.battery.style.get('--fill'), `${pct}%`)
    assert.equal(nodes.battery.dataset.level, pct < 20 ? 'red' : pct <= 50 ? 'amber' : 'green')
    assert.equal(nodes.pct.textContent, pct)
    const budget = Math.max(0, 2189 * pct - 60000)
    const baths = Math.floor(budget / 30000)
    const showers = Math.floor(budget / 10000)
    assert.equal(nodes.left.textContent, Number((budget / 1000).toFixed(1)))
    assert.equal(nodes.baths.textContent, baths)
    assert.equal(nodes.showers.textContent, showers)
    assert.equal(nodes['shower-label'].textContent, showers === 1 ? 'shower' : 'showers')
    assert.equal(nodes['bath-label'].textContent, baths === 1 ? 'shared bath' : 'shared baths')
    assert.equal(nodes.notice.textContent, '')
    assert.equal(nodes.coast.textContent, budget >= 20000 ? 'Reserve intact' : 'Below reserve')
  }
  for (const [scenario, pct, temperature] of [['cool', 100, 'unavailable'], ['mixed', 96, '148 °F']]) {
    nodes.scenario.value = scenario
    listeners.scenario.listener()
    assert.equal(nodes.pct.textContent, pct)
    assert.equal(nodes.temperatures.textContent, `Tank Temp ${temperature}`)
    assert.equal(nodes.notice.textContent, 'Cool pipes. Estimates paused.')
    for (const id of ['left', 'baths', 'showers']) assert.equal(nodes[id].textContent, '—')
    assert.equal(nodes.coast.textContent, 'Unavailable')
  }
  for (const bad of ['-1', '101', '10000', 'NaN', 'Infinity', '', ' ', undefined]) {
    nodes.charge.value = bad
    listeners.charge.listener()
    assert.equal(nodes.liquid.style.height, '0%')
    assert.equal(nodes.battery.hidden, true)
    for (const id of ['pct', 'left', 'baths', 'showers']) assert.equal(nodes[id].textContent, '—')
    assert.equal(nodes.gal.textContent, 'Charge unavailable')
    assert.match(nodes.sentence.textContent, /unavailable/)
  }
})
