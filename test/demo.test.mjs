import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { parseFragment } from 'parse5'

test('synthetic demo keeps assumptions and alternatives with the result at every charge', () => {
  const page = readFileSync(new URL('../docs/demo.md', import.meta.url), 'utf8')
  const fragment = parseFragment(page.slice(page.indexOf('<div'), page.indexOf('</script>') + '</script>'.length))
  const card = fragment.childNodes.find(node => node.tagName === 'div')
  const nodes = {}
  function collect(node) {
    const id = node.attrs?.find(attr => attr.name === 'id')?.value
    if (id) nodes[id] = node
    return node.value ?? node.childNodes.map(collect).join('')
  }
  assert.match(collect(card), /Synthetic example · assumed reserve of 60 gallons/)
  let toggle
  nodes['temperature-unit'].addEventListener = (event, listener) => {
    assert.equal(event, 'click')
    toggle = listener
  }
  let update
  nodes.charge.value = '79'
  nodes.charge.addEventListener = (event, listener) => {
    assert.equal(event, 'input')
    update = listener
  }
  const script = fragment.childNodes.find(node => node.tagName === 'script')
  assert.equal(script.attrs.find(attr => attr.name === 'src').value, 'assets/demo.js')
  nodes.liquid.style = {}
  const source = readFileSync(new URL('../docs/assets/demo.js', import.meta.url), 'utf8')
  runInNewContext(source, { document: { getElementById: id => nodes[id] } })
  assert.equal(nodes.pct.textContent, 79)
  assert.match(nodes.coast.textContent, /^I think we'll have our reserve/)
  assert.equal(nodes.temperatures.textContent, 'Illustrative storage 140 °F · Delivery 110 °F')
  toggle()
  assert.equal(nodes.temperatures.textContent, 'Illustrative storage 60 °C · Delivery 43.33 °C')
  toggle()
  assert.equal(nodes['temperature-unit'].textContent, 'Show °C')
  for (let pct = 0; pct <= 100; pct++) {
    nodes.charge.value = String(pct)
    update()
    assert.equal(nodes.liquid.style.height, `${pct}%`)
    assert.equal(nodes.pct.textContent, pct)
    const budget = Math.max(0, 21896 * pct - 600000)
    const baths = Math.floor(budget / 300000)
    const showers = Math.floor(budget / 100000)
    assert.equal(nodes.left.textContent, Math.floor(budget / 10000))
    assert.equal(nodes.baths.textContent, baths)
    assert.equal(nodes.showers.textContent, showers)
    assert.match(nodes.coast.textContent, budget >= 200000 ? /^I think we'll have our reserve/ : /^My estimate puts us below reserve/)
    const message = nodes.sentence.textContent
    if (pct <= 27) assert.match(message, /below reserve/)
    else if (pct <= 31) assert.match(message, /too little for a full shower or bath/)
    else if (pct <= 41) assert.match(message, new RegExp(`^I’d budget for an estimated ${showers} showers?, with no full shared bath\\.$`))
    else assert.match(message, new RegExp(`^I’d budget for an estimated ${showers} showers or ${baths} shared baths?\\.$`))
  }
  for (const bad of ['-1', '101', '10000', 'NaN', 'Infinity', '', ' ', undefined]) {
    nodes.charge.value = bad
    update()
    assert.equal(nodes.liquid.style.height, '0%')
    for (const id of ['pct', 'gal', 'left', 'baths', 'showers']) assert.equal(nodes[id].textContent, '—')
    assert.match(nodes.sentence.textContent, /unavailable/)
    assert.match(nodes.coast.textContent, /need a valid charge/)
  }
})
