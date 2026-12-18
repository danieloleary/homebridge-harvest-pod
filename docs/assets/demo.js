(() => {
  const fullGallons = 218.96
  const reserveGallons = 60
  const gallonsPerBath = 30
  const gallonsPerShower = 10
  const byId = id => document.getElementById(id)
  const charge = byId('charge')

  function renderCharge() {
    const percent = Number(charge.value)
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
    else if (!baths) message = `There's enough for ${showerCount}, but no full shared bath.`
    else message = `There's enough for ${baths}${baths === 1 ? ' shared bath' : ' shared baths'} or ${showerCount}.`
    byId('sentence').textContent = message
  }

  charge.addEventListener('input', renderCharge)
  renderCharge()
})()
