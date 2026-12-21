(() => {
  const fullGallons = 218.96
  const reserveGallons = 60
  const gallonsPerBath = 30
  const gallonsPerShower = 10
  const byId = id => document.getElementById(id)
  const charge = byId('charge')

  const preference = 'harv.demo.temperature'
  const toggle = byId('temperature-unit')
  let celsius = false
  try { celsius = localStorage.getItem(preference) === 'C' } catch { /* Storage may be blocked. */ }
  toggle.addEventListener('click', () => {
    celsius = !celsius
    try { localStorage.setItem(preference, celsius ? 'C' : 'F') } catch { /* Page-only preference. */ }
    renderCharge()
  })

  function temperature(f) {
    return celsius ? Number(((f - 32) * 5 / 9).toFixed(2)) + ' °C' : f + ' °F'
  }

  function renderCharge() {
    toggle.textContent = celsius ? 'Show °F' : 'Show °C'
    byId('temperatures').textContent = `Illustrative storage ${temperature(140)} · Delivery ${temperature(110)}`
    const percent = typeof charge.value === 'string' && charge.value.trim() ? Number(charge.value) : NaN
    if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
      byId('liquid').style.height = '0%'
      for (const id of ['pct', 'gal', 'left', 'baths', 'showers']) byId(id).textContent = '—'
      byId('sentence').textContent = 'Charge unavailable.'
      byId('coast').textContent = 'I need a valid charge to estimate tonight.'
      return
    }
    const gallons = fullGallons * percent / 100
    // Both counts spend the same budget. Round down only for whole uses.
    const availableGallons = Math.max(0, gallons - reserveGallons)
    const baths = Math.floor(availableGallons / gallonsPerBath)
    const showers = Math.floor(availableGallons / gallonsPerShower)
    byId('liquid').style.height = `${percent}%`
    byId('pct').textContent = percent
    byId('gal').textContent = `about ${gallons.toFixed(0)} equivalent gallons`
    byId('left').textContent = Math.floor(availableGallons)
    byId('baths').textContent = baths
    byId('showers').textContent = showers
    const showerCount = showers + (showers === 1 ? ' shower' : ' showers')
    let message
    if (gallons < reserveGallons) message = "I'm below reserve."
    else if (gallons === reserveGallons) message = "I'm at reserve."
    else if (!showers) message = "I'm above reserve, but there's too little for a full shower or bath."
    else if (!baths) message = `I’d budget for an estimated ${showerCount}, with no full shared bath.`
    else message = `I’d budget for an estimated ${showerCount} or ${baths}${baths === 1 ? ' shared bath' : ' shared baths'}.`
    byId('sentence').textContent = message
    const eveningDraw = 20
    byId('coast').textContent = gallons >= reserveGallons && availableGallons >= eveningDraw
      ? "I think we'll have our reserve at midnight Pacific. Estimated draw is 20 gallons. I saw the pump idle across 120 of 120 elapsed peak minutes."
      : "My estimate puts us below reserve at midnight Pacific. Estimated draw is 20 gallons. I saw the pump idle across 120 of 120 elapsed peak minutes."

  }

  charge.addEventListener('input', renderCharge)
  renderCharge()
})()
