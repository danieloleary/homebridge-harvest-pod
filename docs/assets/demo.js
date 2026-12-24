import { REFERENCE_CAPACITY, thermalReading, usableHeat, fullUses } from './thermal.mjs'

const reserveGallons = 60
const gallonsPerBath = 30
const gallonsPerShower = 10

// All values are invented together. Each example represents one synthetic
// observation, including the pipe readings that may differ from the tank top.
export function demoReading(percent, scenario) {
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) return thermalReading({})
  const warmth = Math.min(1, percent / 60)
  const normal = { tankTop: Math.round(65 + 81 * warmth), supplyProbe: Math.round(63 + 81 * warmth), pipeProbe: Math.round(62 + 56 * warmth) }
  const probes = scenario === 'mixed' ? { tankTop: 148, supplyProbe: 106, pipeProbe: 84 }
    : scenario === 'cool' ? { supplyProbe: 85, pipeProbe: 82 } : normal
  return thermalReading({ gallons: REFERENCE_CAPACITY * percent / 100, capacity: REFERENCE_CAPACITY, ...probes })
}

export function bindDemo(document, storage) {
  const byId = id => document.getElementById(id)
  const charge = byId('charge')
  const scenario = byId('scenario')
  const preference = 'harv.demo.temperature'
  const toggle = byId('temperature-unit')
  let celsius = false
  try { celsius = storage.getItem(preference) === 'C' } catch { /* Storage may be blocked. */ }
  toggle.addEventListener('click', () => {
    celsius = !celsius
    try { storage.setItem(preference, celsius ? 'C' : 'F') } catch { /* Page-only preference. */ }
    renderCharge()
  })

  function temperature(f) {
    if (f === null) return 'unavailable'
    return celsius ? Number(((f - 32) * 5 / 9).toFixed(2)) + ' °C' : f + ' °F'
  }

  const number = value => value === null ? '—' : Number(value.toFixed(1))
  function renderCharge() {
    toggle.textContent = celsius ? 'Show °F' : 'Show °C'
    const input = typeof charge.value === 'string' && charge.value.trim() ? Number(charge.value) : NaN
    const reading = demoReading(input, scenario.value)
    const { percent, equivalentGallons: gallons, topF, deliveryF, evidence, notice } = reading
    byId('temperatures').textContent = `Tank top ${temperature(topF)} · Hot water ${temperature(deliveryF)}`
    byId('probes').textContent = `Pipe probes · T1 ${temperature(evidence.T1)} · T10 ${temperature(evidence.T10)}`
    byId('notice').textContent = notice ?? ''
    byId('liquid').style.height = `${percent ?? 0}%`
    byId('pct').textContent = number(percent)
    byId('gal').textContent = gallons === null ? 'Charge unavailable' : `${number(gallons)} equivalent gallons`
    const available = usableHeat(gallons, reserveGallons, reading.estimatesPaused)
    const baths = fullUses(available, gallonsPerBath)
    const showers = fullUses(available, gallonsPerShower)
    byId('left').textContent = number(available)
    byId('baths').textContent = number(baths)
    byId('showers').textContent = number(showers)
    let message
    if (available === null) message = 'Hot-water estimates unavailable.'
    else if (gallons < reserveGallons) message = "I'm below reserve."
    else if (gallons === reserveGallons) message = "I'm at reserve."
    else if (!showers) message = "I'm above reserve, but there's too little for a full shower or bath."
    else {
      const showerCount = showers + (showers === 1 ? ' shower' : ' showers')
      message = baths ? `I’d budget for an estimated ${showerCount} or ${baths}${baths === 1 ? ' shared bath' : ' shared baths'}.`
        : `I’d budget for an estimated ${showerCount}, with no full shared bath.`
    }
    byId('sentence').textContent = message
    const eveningDraw = 20
    byId('coast').textContent = available === null ? 'I need a valid reading with agreeing measurements to estimate tonight.'
      : gallons >= reserveGallons && available >= eveningDraw
        ? "I think we'll have our reserve at midnight Pacific. Estimated draw is 20 gallons."
        : 'My estimate puts us below reserve at midnight Pacific. Estimated draw is 20 gallons.'
  }
  charge.addEventListener('input', renderCharge)
  scenario.addEventListener('change', () => {
    charge.value = { normal: '79', cool: '100', mixed: '96' }[scenario.value]
    renderCharge()
  })
  renderCharge()
}

if (typeof document !== 'undefined') bindDemo(document, window.localStorage)
