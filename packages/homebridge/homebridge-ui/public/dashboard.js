(() => {
  const byId = (id) => document.getElementById(id)
  const root = document.querySelector('.harvest')
  const gauge = root.querySelector('.gauge')
  const rows = byId('instruments')
  const ui = window.homebridge
  const form = byId('settings-form')
  const absent = 'Unavailable'
  const activeRows = new Map()
  const age = byId('age')
  let appKey
  let freshnessMs
  let expiryMs

  const icons = {
    'tank-thermometer': 'M11 4a2 2 0 0 0-4 0v9a4 4 0 1 0 4 0V4Zm-2 5v7m7-10h4v11h-4',
    'water-thermometer': 'M11 4a2 2 0 0 0-4 0v9a4 4 0 1 0 4 0V4Zm-2 5v7m9-2c1.6 2 2.8 3.2 2.8 4.6a2.8 2.8 0 0 1-5.6 0c0-1.4 1.2-2.6 2.8-4.6Z',
    'water-flow': 'M12 3c3.5 4.2 5 6.3 5 8.5a5 5 0 0 1-10 0c0-2.2 1.5-4.3 5-8.5ZM4 20h16',
    'heat-call': 'M2 15h4m12 0h4M8 13a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm8 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM9 13l6-6',
    'heat-pump': 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm7 3a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 5c-2 0-2-3-1-3s1 2 1 3Zm0 0c1-1 4 0 3 1s-2 0-3-1Zm0 0c1 2-1 4-2 3s1-2 2-3Z',
  }

  // Avoid repeated announcements from live regions when a reading is unchanged.
  function setText(element, value) {
    if (element.textContent !== value) element.textContent = value
  }

  function applyPresentation({ tokens, instruments }) {
    const { material, radiusPx, freshness, spacingGridPt, motion, type } = tokens
    const { ink, paper, muted, heatGradient, waterGradient, charge } = tokens.color
    const { backdrop } = material
    const css = {
      ink, paper, muted,
      'charge-green': charge.green, 'charge-amber': charge.amber, 'charge-red': charge.red,
      family: `-apple-system, "${type.appleFamily}", "${type.otherFamily}", system-ui, sans-serif`,
      'hero-min': `${type.hero.sizePt.min}px`, 'hero-max': `${type.hero.sizePt.max}px`,
      label: `${type.label.sizePt}pt`,
      shadow: `${material.shadow.offsetXPx}px ${material.shadow.offsetYPx}px ${material.shadow.blurPx}px color-mix(in srgb, var(--ink) ${material.shadow.opacity * 100}%, transparent)`,
      'heat-low': heatGradient.lowCharge,
      'heat-high': heatGradient.highCharge,
      'water-light': waterGradient.surface,
      'water-deep': waterGradient.deep,
      'card-radius': `${radiusPx.card}px`,
      'inner-radius': `${radiusPx.cardMinimum}px`, 'chip-radius': `${radiusPx.chip}px`,
      grid: `${spacingGridPt}px`,
      'hero-weight': type.hero.weight,
      tracking: `${type.label.trackingEm}em`,
      backdrop: `saturate(${backdrop.saturation}) blur(${backdrop.blurPx}px)`,
      'battery-motion': `${(motion.durationMs.min + motion.durationMs.max) / 2}ms ${motion.easing}`,
      frost: `saturate(${freshness.stale.saturation}) opacity(${freshness.stale.opacity})`,
    }
    for (const [name, value] of Object.entries(css)) root.style.setProperty(`--${name}`, value)
    for (const instrument of instruments) {
      if (instrument.field === 'ThermalBattery') {
        byId('battery-title').textContent = instrument.name
        continue
      }
      const row = document.createElement('div')
      row.className = 'instrument'
      row.dataset.field = instrument.field
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      svg.setAttribute('viewBox', '0 0 24 24')
      svg.setAttribute('width', '20')
      svg.setAttribute('height', '20')
      svg.setAttribute('fill', 'none')
      svg.setAttribute('stroke', 'currentColor')
      svg.setAttribute('stroke-width', '1.5')
      svg.setAttribute('stroke-linecap', 'round')
      svg.setAttribute('stroke-linejoin', 'round')
      svg.setAttribute('aria-hidden', 'true')
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      path.setAttribute('d', icons[instrument.icon])
      svg.append(path)
      const name = document.createElement('dt')
      const labels = {
        TankTemp: 'Tank top', HotWaterTemp: 'Mixed hot water',
        WaterFlow: 'Water Flow', HeatCall: 'Thermostat request', HeatPump: 'Heat Pump',
      }
      name.textContent = labels[instrument.field]
      const descriptions = {
        TankTemp: 'Temperature at the top of the tank.',
        HotWaterTemp: 'Temperature after hot and cold water mix.',
        WaterFlow: 'Hot water flowing per minute.',
        HeatCall: 'What the thermostat is asking for.',
      }
      if (descriptions[instrument.field]) {
        const help = document.createElement('span')
        help.className = 'hint'
        help.textContent = descriptions[instrument.field]
        row.append(help)
      }
      const reading = document.createElement('dd')
      const value = document.createTextNode(absent)
      reading.append(value)
      let wattage
      if (instrument.field === 'HeatPump') {
        wattage = document.createElement('span')
        wattage.className = 'wattage'
        wattage.hidden = true
        reading.append(wattage)
      }
      row.append(svg, name, reading)
      rows.append(row)
      activeRows.set(instrument.field, { row, value, wattage })
    }
  }

  const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max
  const whole = (value, max) => Number.isSafeInteger(value) && value >= 0 && value <= max

  function ageWords(seconds) {
    if (!whole(seconds, 8.64e12)) return 'age unavailable'
    if (seconds < 60) return 'less than a minute ago'
    const minutes = Math.floor(seconds / 60)
    if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`
    const hours = Math.floor(minutes / 60)
    return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`
  }

  function nextAction(reading, logger) {
    const code = reading?.failure?.code
    if (code === 'pod_login_required' || code === 'pod_login_refused') {
      if (logger) return 'Check the logger’s Pod username and app password. Wait for a new reading.'
      return code === 'pod_login_required'
        ? 'Create an app password in the Pod console and paste it above.'
        : 'Check the Pod username and app password. If set, HARVEST_POD_APP_PASSWORD overrides the saved password.'
    }
    if (code === 'busy') return 'Wait five minutes before the next Pod check.'
    if (code === 'invalid_config') return logger ? 'Enter the full path to the logger file on Homebridge.' : 'Enter the Pod’s local address.'
    if (code === 'network_error') return 'Check that Homebridge can reach the Pod address on your network.'
    if (code === 'logger_unavailable') return 'Check that Homebridge can open this file.'
    if (code === 'storage_unavailable') return 'Check Homebridge storage, free space and write access.'
    if (code === 'logger_unreadable') {
      if (reading.failure.message === 'The logger database has no pod_status table.') {
        return 'Check the logger schema. The database needs a pod_status table.'
      }
      return 'Choose the logger database and check that it and its sidecar files are regular files.'
    }
    if (code === 'sqlite_error') return 'Check the logger database schema, file health and read access.'
    if (code === 'api_drift') {
      if (/HTTP (401|403)\./.test(reading.failure.message ?? '')) return 'Check the Pod’s network access.'
      return 'Check the reading time and Homebridge log.'
    }
    if (reading?.meta?.status === 'stale') {
      return logger ? 'Check when the logger last updated the file.' : 'Check the time on the Pod.'
    }
    if (reading?.meta?.status === 'dead') return 'Check the connection.'
    if (!reading?.observation) return logger ? 'No reading. Check that the logger is writing to this file.' : 'No reading. Check the Homebridge log.'
    return ''
  }

  const sourceName = source => source === 'logger-db' ? 'Logger file' : 'Pod'

  function history(reading, preview) {
    const { meta, observation } = reading ?? {}
    const at = Date.parse(meta?.observedAt)
    const sensors = [observation?.ThermalBattery?.percent, observation?.TankTemp?.fahrenheit,
      observation?.HotWaterTemp?.fahrenheit, observation?.WaterFlow?.gallonsPerMinute,
      observation?.HeatCall?.active, observation?.HeatPump?.running]
    const present = sensors.filter(value => Number.isFinite(value) || typeof value === 'boolean').length
    byId('health').hidden = !reading
    setText(byId('sensors'), `${present} of 6 available.`)
    const localTime = (id, time) => {
      const target = byId(id)
      const date = new Date(time)
      setText(target, Number.isFinite(date.getTime()) ? date.toLocaleString() : absent)
      target.title = Number.isFinite(date.getTime()) ? date.toISOString() : ''
    }
    localTime('last-good', at)
    byId('deadline').hidden = !Number.isFinite(at) || meta.status === 'unavailable'
    setText(byId('deadline-label'), meta?.status === 'fresh' ? 'Fresh until' : 'Went stale at')
    localTime('poll-deadline', at + freshnessMs)
    byId('first-reading').hidden = preview || !reading?.firstFreshAt
    localTime('first-time', Date.parse(reading?.firstFreshAt))
  }

  const unitButton = byId('units')
  const preference = 'harvest-pod.dashboard.units'
  let metric = false
  try { metric = localStorage.getItem(preference) === 'metric' } catch { /* Storage may be blocked. */ }
  const unitLabel = () => setText(unitButton, metric ? 'Show °F and US gallons' : 'Show °C and liters')
  unitLabel()
  let updateUnits
  unitButton.addEventListener('click', () => {
    metric = !metric
    try { localStorage.setItem(preference, metric ? 'metric' : 'us') } catch { /* Keep this page usable. */ }
    unitLabel()
    updateUnits?.()
  })

  let timer
  function render(reading, { preview = false, source = reading?.meta?.source, message = '' } = {}) {
    clearTimeout(timer)
    const meta = reading?.meta
    const at = Date.parse(meta?.observedAt)
    const elapsed = Math.max(Date.now() - at, meta?.ageSeconds * 1000)
    const usable = reading?.observation && ['fresh', 'stale'].includes(meta?.status) && whole(meta.ageSeconds, 8.64e12) && Number.isFinite(elapsed)
    const status = usable ? elapsed >= expiryMs ? 'dead' : elapsed > freshnessMs ? 'stale' : meta.status
      : meta?.status === 'dead' ? 'dead' : 'unavailable'
    const fresh = status === 'fresh'
    const observation = fresh || status === 'stale' ? reading?.observation : null
    const { ThermalBattery, TankTemp, HotWaterTemp, WaterFlow, HeatCall, HeatPump } = observation ?? {}
    const percent = ThermalBattery?.percent
    const gallons = ThermalBattery?.equivalentGallons
    const hasCharge = inRange(percent, 0, 100)
    const hasGallons = inRange(gallons, 0, 2000) &&
      (ThermalBattery.capacityEquivalentGallons == null || gallons <= ThermalBattery.capacityEquivalentGallons)
    const hasTop = inRange(TankTemp?.fahrenheit, -40, 250)
    const hasTank = hasCharge || hasGallons || hasTop
    const logger = source === 'logger-db'
    const current = reading && { ...reading, observation, meta: { ...meta, status } }
    const ageText = Number.isFinite(elapsed) ? ageWords(Math.floor(elapsed / 1000)) : ''
    const label = source ? sourceName(source) : ''
    const badge = { stale: 'Stale', dead: 'Expired', unavailable: 'Unavailable' }[status]
    const action = message || (reading ? nextAction(current, logger) : '')
    const failure = status === 'unavailable' && reading && !preview && ui
    const scope = preview ? 'Test reading' : 'Latest bridge reading'
    setText(byId('reading-scope'), ui && reading ? scope + (failure ? ' unavailable.' : '') : '')
    byId('badge').hidden = !reading || !badge
    byId('badge').dataset.status = status
    setText(byId('badge'), badge ?? '')
    setText(age, reading ? [label, ageText && (observation ? ageText : 'Last reading ' + ageText)].filter(Boolean).join(' · ') : '')
    age.title = meta?.observedAt ?? ''
    if (ui) {
      const compare = fresh && hasCharge
      setText(byId('comparison'), compare ? 'Open Thermal Battery in Apple Home and compare it with the reading above.'
        : 'Check for a current reading in Apple Home.')
    }
    byId('password-override').hidden = !preview || !reading?.passwordOverride
    byId('help-link').hidden = !ui || !(reading?.failure?.code === 'pod_login_refused' || (fresh && !hasTop))
    root.querySelector('.battery-card').hidden = !hasCharge && !hasGallons
    rows.dataset.status = status === 'dead' ? 'unavailable' : status
    drawBattery(gauge, hasCharge ? percent : null, rows.dataset.status)
    setText(byId('charge'), hasCharge ? `${Math.round(percent)}%` : '–')
    history(current, preview)

    const ledger = reading?.answers?.comfort_ledger
    byId('comfort').hidden = !fresh || !ledger
    for (const [id, words] of Object.entries({
      coast: ledger?.coast_tonight?.sentence, morning: ledger?.morning_sentence, schedule: ledger?.schedule_sentence,
    })) {
      const target = byId('comfort-' + id)
      target.parentElement.hidden = !fresh || !words || words === absent
      setText(target, fresh && words ? words : '')
    }
    const refill = reading?.answers?.time_to_full
    const minutes = refill?.minutes_to_full
    const baths = reading?.answers?.showers_available?.baths_available
    const time = !fresh || !whole(minutes, 7 * 24 * 60) ? absent
      : minutes === 0 ? 'Comfortably full' : `≈ ${minutes} min${refill.charging ? '' : ' once charging'}`
    setText(byId('refill'), time)
    setText(byId('time-to-full'), time)
    setText(byId('baths'), fresh && whole(baths, 2000) ? `≈ ${baths}` : absent)
    byId('outlook').hidden = Boolean(ui) || !fresh
    const pump = HeatPump?.running
    const display = {
      HeatCall: HeatCall?.active === true ? 'Heating requested' : HeatCall?.label ?? absent,
      HeatPump: typeof pump === 'boolean' ? (pump ? 'Running' : 'Idle') : absent,
    }
    for (const [key, { row, value, wattage }] of activeRows) {
      if (key in display) setText(value, display[key] === absent || fresh ? display[key] : display[key] + ' at last reading')
      if (wattage) {
        const hasWatts = fresh && typeof pump === 'boolean' && inRange(HeatPump?.watts, 0, 30000)
        setText(wattage, hasWatts ? ` ${Math.round(HeatPump.watts)} W` : '')
        wattage.hidden = !hasWatts
      }
      const heating = (key === 'HeatCall' && HeatCall?.active === true) || (key === 'HeatPump' && pump === true)
      row.dataset.active = String(fresh && heating)
    }
    updateUnits = () => {
      const factor = metric ? 3.785411784 : 1
      const volume = metric ? 'L' : 'gal'
      const reference = metric ? '43.33 °C' : '110 °F'
      const amount = gal => `${Number((gal * factor).toFixed(1))} ${volume}`
      const temperature = f => !inRange(f, -40, 250) ? absent
        : metric ? `${((f - 32) * 5 / 9).toFixed(2)} °C` : `${f} °F`
      const safety = reading?.siri?.temperature_safety
      const notes = []
      if (fresh && safety?.tank_at_or_below_floor === true) notes.push(`Tank at or below ${temperature(safety.storage_floor_f)}.`)
      if (fresh && safety?.mixed_above_ceiling === true) notes.push(`Mixed water above ${temperature(safety.delivery_ceiling_f)}.`)
      setText(byId('warnings'), notes.join(' '))
      setText(byId('gallons'), hasGallons ? `${amount(gallons)} stored at ${reference}` : absent)
      const usableGallons = reading?.answers?.tank_state?.gallons_above_reserve
      setText(byId('above-reserve'), fresh && inRange(usableGallons, 0, 2000) ? amount(usableGallons) : absent)
      const probes = observation?.thermalEvidence
      const pipe = probes?.T1 != null || probes?.T10 != null ? `T1 ${temperature(probes.T1)} · T10 ${temperature(probes.T10)}` : ''
      setText(byId('pipe-probes'), [pipe, observation && meta?.thermalNotice].filter(Boolean).join(' · ') || absent)
      const flow = WaterFlow?.gallonsPerMinute
      const values = {
        TankTemp: temperature(TankTemp?.fahrenheit),
        HotWaterTemp: temperature(HotWaterTemp?.fahrenheit),
        WaterFlow: inRange(flow, 0, 64) ? `${(flow * factor).toFixed(2)} ${metric ? 'L/min' : 'gpm'}` : absent,
      }
      for (const [key, value] of Object.entries(values)) {
        const row = activeRows.get(key)
        if (row) setText(row.value, value === absent || fresh ? value : value + ' at last reading')
      }
      const summary = fresh ? reading?.siri?.sentence ?? '' : ui ? '' : action
      byId('sentence').hidden = !summary
      setText(byId('sentence'), metric
        ? summary.replace(/(-?\d+(?:\.\d+)?) degrees Fahrenheit/g,
          (_, f) => Number(((Number(f) - 32) * 5 / 9).toFixed(2)) + ' degrees Celsius')
        : summary)
      const measurement = !observation ? '' : !hasTank ? 'No tank reading yet. Check the source and try again.'
        : !hasCharge ? [hasTop && 'Tank top ' + values.TankTemp + '.', 'Tank charge unavailable.'].filter(Boolean).join(' ')
        : status === 'stale' ? 'At last reading' : ''
      setText(byId('measurement'), measurement)
    }
    updateUnits()
    const reuse = fresh && preview && !logger ? 'This check may reuse a recent reading from the same Pod.' : ''
    setText(byId('next-action'), [action, reuse].filter(Boolean).join(' '))
    if (usable && status !== 'dead') {
      // Recheck on the exact source deadline even while a request is outstanding.
      const boundary = fresh ? freshnessMs + 1 : expiryMs
      timer = setTimeout(() => render(reading, { preview, source, message }), Math.min(60_000 - elapsed % 60_000, boundary - elapsed))
    }
  }

  async function householdSettings() {
    const list = byId('household-keys')
    const result = byId('household-result')
    const label = byId('household-label')
    const generate = byId('generate-household')
    const issued = byId('issued-key')
    const issuedField = byId('issued-household')
    let issuedId
    let keys = []
    const hideIssued = () => {
      issued.value = ''
      issuedField.hidden = true
      issuedId = undefined
    }
    byId('hide-issued-key').addEventListener('click', () => {
      hideIssued()
      generate.focus()
    })
    for (const section of [byId('household'), byId('advanced-settings')]) {
      section.addEventListener('toggle', () => { if (!section.open) hideIssued() })
    }
    const renderKeys = () => {
      list.replaceChildren(...keys.map(({ id, label: name }) => {
        const row = document.createElement('li')
        const revoke = document.createElement('button')
        revoke.type = 'button'
        revoke.className = 'text-button'
        revoke.textContent = 'Revoke'
        revoke.setAttribute('aria-label', `Revoke ${name}`)
        revoke.addEventListener('click', () => change(async () => {
          keys = await ui.request('/revoke-household-key', { id })
          if (issuedId === id) hideIssued()
          return 'Household key revoked.'
        }))
        const reference = document.createElement('code')
        if (keys.filter(key => key.label === name).length > 1) reference.textContent = id.slice(-8)
        row.append(`${name} `, reference, ' ', revoke)
        return row
      }))
    }
    const change = async (operation) => {
      generate.disabled = true
      for (const button of list.querySelectorAll('button')) button.disabled = true
      try {
        result.textContent = await operation()
      } catch (error) {
        result.textContent = error?.message || 'Could not update household keys.'
      } finally {
        renderKeys()
        generate.disabled = false
      }
    }
    byId('household-form').addEventListener('submit', (event) => {
      event.preventDefault()
      if (generate.disabled) return
      void change(async () => {
        const { key, ...entry } = await ui.request('/new-household-key', { label: label.value.trim() })
        keys.push(entry)
        label.value = ''
        issuedId = entry.id
        issued.value = key
        issuedField.hidden = false
        issued.focus()
        issued.select()
        return ''
      })
    })
    await change(async () => {
      try {
        keys = await ui.request('/household-keys')
      } catch {
        return 'Couldn’t load keys. Try again.'
      }
      return keys.length === 0 ? 'No household keys yet.' : ''
    })
  }

  async function settings() {
    root.classList.add('settings-mode')
    // Copy the blocks and strip the retired credential before any UI request.
    const blocks = (await ui.getPluginConfig()).map(({ labelPassword, ...config }) => config)
    const saved = blocks[0] ?? { platform: 'HarvestPod', name: 'Harvest Pod' }
    const fields = [...form.elements].filter(input => input.name)
    const inputs = form.elements
    const advanced = byId('advanced-settings')
    const button = byId('test-connection')
    const password = inputs.podAppPassword
    const ownerKey = inputs.agentToken
    const toggleKey = byId('toggle-key')
    const returnLive = byId('return-live')
    const native = () => inputs.transport.value === 'native'
    const values = () => {
      const config = { ...saved }
      for (const input of fields) {
        if (input.type === 'checkbox') config[input.name] = input.checked
        else if (input.value === '') delete config[input.name]
        else config[input.name] = input.type === 'number' ? input.valueAsNumber : input.value
      }
      return config
    }
    for (const input of fields) {
      const value = saved[input.name]
      if (input.type === 'checkbox') input.checked = value === true
      else if (input.name === 'pollIntervalSeconds' && Number.isInteger(value) && value < 300) input.value = 300
      else if (value !== undefined) input.value = value
    }
    inputs.transport.value = saved.transport ?? (saved.dbPath ? 'logger-db' : 'native')
    const initial = values()
    let revision = 0
    let testId = 0
    let requestId = 0
    let update = Promise.resolve()
    let proof
    let preview
    let editing = false
    let changed = false
    let connectionChanged = false
    let stageFailed = false
    let paired = false
    let pending = false
    const edit = () => {
      editing = true
      byId('compact').hidden = true
      byId('connection-fields').hidden = false
    }
    byId('edit-connection').addEventListener('click', () => {
      edit()
      inputs.transport.focus()
    })
    const showHelp = () => {
      advanced.open = byId('connection-help').open = true
      const field = native() ? inputs.podUsername : inputs.host
      field.focus()
    }
    byId('help-link').addEventListener('click', showHelp)
    function showConnection() {
      const direct = native()
      byId('native-fields').hidden = !direct
      byId('logger-fields').hidden = direct
      byId('pod-identity').hidden = !direct
      const address = byId('address')
      const login = byId('pod-login')
      if (direct) byId('native-fields').prepend(address, login)
      else {
        byId('connection-help').append(address)
        byId('pod-settings').append(login)
        byId('pod-settings').open = Boolean(password.value)
      }
      setText(byId('saved-source'), inputs.transport.selectedOptions[0].textContent)
      setText(byId('source-hint'), direct ? 'Homebridge reads your thermal battery’s charge and temperatures directly from the Pod on your network.'
        : 'Your logger saves readings from the Pod in a file Homebridge can open.')
      setText(address.querySelector('label'), direct ? 'Pod address' : 'Pod address for missing tank temperature')
      setText(byId('host-hint'), direct ? 'Enter the Pod’s local name or IP address, without a page path.'
        : 'Use only if Homebridge can reach the Pod without signing in.')
      setText(byId('pod-password-hint'), direct ? 'Create an app password in the Pod console and paste it here if your Pod asks for one.'
        : 'Paste the password here and save in Homebridge so your logger can read it.')
    }

    function showLocal() {
      const enabled = inputs.listenerEnabled.checked
      const address = inputs.listenerAddress.value
      byId('listener-fields').hidden = !enabled
      byId('keys-off').hidden = enabled
      byId('owner-fields').hidden = !enabled && !ownerKey.value
      byId('history').hidden = !enabled && !inputs.pairedDataPath.value
      byId('network-warning').hidden = !address || address.startsWith('127.')
      const current = values()
      byId('address-change').hidden = proof?.saved || (initial.listenerAddress === current.listenerAddress &&
        initial.listenerPort === current.listenerPort && initial.listenerEnabled === current.listenerEnabled)
      setText(byId('generate-key'), ownerKey.value ? 'Replace owner key' : 'Generate owner key')
      const url = enabled && proof?.appUrl ? new URL(proof.appUrl) : null
      const loopback = url?.hostname.startsWith('127.')
      const local = location.hostname === 'localhost' || location.hostname.startsWith('127.')
      const reachable = url && (!loopback || local)
      const app = byId('open-app')
      const glance = byId('glance-url')
      app.hidden = byId('glance').hidden = !reachable
      byId('agent-address').hidden = !url
      if (reachable) {
        app.href = url.href
        glance.href = url.href + 'pwa/'
      } else {
        app.removeAttribute('href')
        glance.removeAttribute('href')
      }
      setText(byId('mcp-url'), url ? url.href + 'mcp' : '')
      setText(byId('siri-url'), url ? url.href + 'tank.json' : 'your saved local address/tank.json')
      const status = !enabled ? 'Local access is off.' : !proof ? 'Couldn’t check Harv.'
        : !proof.access ? ''
        : !url ? 'Harv didn’t respond. Check the saved address and restart the child bridge.'
        : loopback ? 'Open Harv on the Homebridge computer.' : 'Homebridge can reach Harv.'
      setText(byId('app-status'), status)
    }
    function showSchedule() {
      const seconds = inputs.pollIntervalSeconds.valueAsNumber || 300
      setText(byId('minutes'), `${Number((seconds / 60).toFixed(2))} minutes`)
      const warning = 'Apple Home may show No Response between checks. Try 300 seconds.'
      setText(byId('poll-warning'), seconds * 1000 >= freshnessMs ? warning : '')
      const timing = preview?.polling
      byId('timing').hidden = timing?.sourceLagMs == null
      if (timing?.sourceLagMs == null) return
      const next = timing.sourceLagMs + timing.readDurationMs + timing.nextDelaySeconds * 1000
      const retry = next + timing.readDurationMs + timing.retryDelaySeconds * 1000
      setText(byId('poll-timing'), `About ${Math.ceil(next / 1000)} seconds if no new reading arrives.`)
      setText(byId('retry-warning'), next > freshnessMs ? warning : retry > freshnessMs ? 'A retry could leave a gap in Apple Home.' : '')
    }
    const bridge = () => proof?.reading
    function showSave() {
      const loggerPassword = !native() && initial.podAppPassword !== values().podAppPassword
      const save = stageFailed ? 'Homebridge couldn’t accept this change. Reopen settings.'
        : !proof ? 'Couldn’t check saved settings.'
        : !proof.saved ? 'Choose Save in Homebridge.' + (loggerPassword ? ' Then wait for your logger to write a new reading.' : '')
        : 'Saved in Homebridge.' + (changed ? ' Restart the child bridge if Homebridge asks.' : '')
      setText(byId('save-state'), pending ? '' : save)
    }
    function showBridge() {
      const live = bridge()
      const child = proof?.child && live?.childBridge === true && live.meta?.source === proof.source
      const childStatus = !proof || !proof.child ? ''
        : child ? 'Child bridge responded.' : proof.access ? 'Child bridge configured.' : 'Check the child bridge in Homebridge.'
      setText(byId('bridge-state'), childStatus)
      showLocal()
      showSave()
      returnLive.hidden = !preview || !live?.observation
      if (pending || preview || connectionChanged) return
      const message = live ? '' : proof?.access ? 'Bridge reading unavailable. Check the child bridge in Homebridge.'
        : paired ? 'Check the latest reading in Apple Home.' : 'Check the settings above before saving.'
      render(live, { message })

    }
    const refresh = async () => {
      const id = ++requestId
      const atRevision = revision
      const response = await ui.request('/setup', values()).catch(() => null)
      if (id !== requestId || atRevision !== revision) return
      proof = response
      if (!editing && !changed && !preview && !pending && proof?.saved && liveReadingAvailable()) {
        byId('compact').hidden = false
        byId('connection-fields').hidden = true
      } else if (proof?.access && !liveReadingAvailable()) edit()
      showBridge()
    }
    function liveReadingAvailable() {
      const live = bridge()
      return live?.meta?.status === 'fresh' && live.observation && live.meta.source === proof.source && Date.now() - Date.parse(live.meta.observedAt) <= freshnessMs
    }
    returnLive.addEventListener('click', () => {
      connectionChanged = false
      preview = null
      showSchedule()
      showBridge()
      void refresh()
    })

    const showOwnerKey = show => {
      ownerKey.type = show ? 'text' : 'password'
      toggleKey.textContent = show ? 'Hide key' : 'Show key'
    }
    toggleKey.addEventListener('click', () => showOwnerKey(ownerKey.type === 'password'))
    for (const section of [advanced, byId('local-app-settings')]) {
      section.addEventListener('toggle', () => { if (!section.open) showOwnerKey(false) })
    }
    function validate(input) {
      if (input === inputs.host || input === inputs.dbPath) input.setCustomValidity('')
      if ([inputs.galPerShower, inputs.galPerBath].includes(input)) {
        input.setCustomValidity(input.value && !inRange(input.valueAsNumber, 1, 2000) ? 'Enter a value from 1 to 2,000 gallons.' : '')
      }
      const valid = input.validity.valid
      input.setAttribute('aria-invalid', String(!valid))
      return valid
    }
    function stage() {
      const invalid = fields.find(input => !validate(input))
      if (invalid) {
        for (const details of root.querySelectorAll('details')) {
          if (details.contains(invalid)) details.open = true
        }
        invalid.reportValidity()
        return
      }
      const config = values()
      const staged = revision
      update = update.catch(() => {}).then(() => ui.updatePluginConfig([config, ...blocks.slice(1)]))
      update.catch(() => {
        if (staged === revision) {
          stageFailed = true
          showSave()
        }
      })
      return update
    }
    function changedField(input) {
      revision++
      changed = true
      stageFailed = false
      if (proof) proof.saved = false
      if (input === inputs.transport) showConnection()
      const relevant = ['transport', 'host', 'dbPath', 'podUsername', 'podAppPassword', 'pollIntervalSeconds', 'plannedGallons',
        'galPerShower', 'galPerBath', 'reserveGallons'].includes(input.name)
      if (relevant) {
        connectionChanged = true
        testId++
        pending = button.disabled = false
        preview = null
        returnLive.hidden = true
        render(null, { message: 'Settings changed. Check a reading again.' })
      }
      showSchedule()
      showLocal()
      showSave()
      validate(input)
    }
    // Save can run before blur. Stage password pastes while the field still has focus.
    for (const input of fields) {
      input.addEventListener('input', () => {
        changedField(input)
        if (input === password) stage()
      })
      input.addEventListener('change', () => {
        if (input !== password) stage()
      })
    }
    form.addEventListener('submit', event => event.preventDefault())
    byId('generate-key').addEventListener('click', async event => {
      const generate = event.currentTarget
      const result = byId('owner-key-result')
      const replace = Boolean(ownerKey.value)
      generate.disabled = true
      try {
        ownerKey.value = await ui.request('/new-key')
        changedField(ownerKey)
        const staged = stage()
        if (!staged) return
        await staged
        ownerKey.focus()
        setText(result, replace ? 'After saving and restarting, update Harv and your agents. Household keys still work.'
          : 'Save and restart the child bridge to use this key.')
      } catch {
        setText(result, 'Could not prepare a new owner key.')
      } finally {
        generate.disabled = false
      }
    })

    button.addEventListener('click', async () => {
      const active = native() ? inputs.host : inputs.dbPath
      if (!active.value.trim()) {
        edit()
        active.focus()
        active.setCustomValidity(nextAction({ failure: { code: 'invalid_config' } }, !native()))
        active.reportValidity()
        render(null, { message: active.validationMessage })
        return
      }
      const id = ++testId
      connectionChanged = false
      pending = button.disabled = true
      preview = null
      returnLive.hidden = true
      showSchedule()
      showSave()
      render(null, { message: native() ? 'Checking the Pod…' : 'Reading the logger file…' })
      try {
        const result = await ui.request('/preview', values())
        if (id !== testId) return
        preview = result
        if (result.meta?.status !== 'fresh' || !result.observation) edit()
        if (result.failure?.code === 'invalid_config') {
          active.setCustomValidity(nextAction(result, !native()))
          active.reportValidity()
        }
        render(result, { preview: true, source: inputs.transport.value })
      } catch {
        if (id !== testId) return
        preview = {}
        edit()
        render(null, { message: 'Couldn’t check a reading. Reopen Harvest Pod settings.' })
      } finally {
        if (id === testId) {
          pending = button.disabled = false
          showSchedule()
          showSave()
          returnLive.hidden = !bridge()?.observation
        }
      }
    })
    const checkPairing = async () => {
      const check = byId('check-setup')
      const qr = byId('bridge-qr')
      const fallback = byId('numeric-fallback')
      const instructions = byId('pairing-instructions')
      check.disabled = true
      qr.hidden = fallback.hidden = byId('pairing-hint').hidden = byId('compare').hidden = true
      fallback.open = false
      qr.removeAttribute('src')
      setText(byId('pairing-code'), '')
      setText(byId('pairing-time'), '')
      setText(instructions, 'Checking pairing…')
      const result = await ui.request('/pairing').catch(() => null)
      paired = result?.status === 'paired'
      byId('compare').hidden = !paired
      if (result?.status === 'ready') {
        setText(instructions, 'In Apple Home, choose Add Accessory and scan this code.')
        qr.src = result.image
        qr.hidden = fallback.hidden = byId('pairing-hint').hidden = false
        setText(byId('pairing-code'), result.fallback)
      } else {
        setText(instructions, paired ? 'Pairing recorded. Check for Thermal Battery in Apple Home.'
          : !result ? 'Couldn’t check pairing. Try again.'
          : result.status === 'setup' ? 'In Homebridge, enable Child Bridge for Harvest Pod.'
          : 'No pairing code available here. Check the child bridge in Homebridge.')
      }
      setText(byId('pairing-time'), 'Last checked ' + new Date().toLocaleTimeString())
      check.disabled = false
      if (!bridge() && !pending && !preview) showBridge()
    }
    byId('check-setup').addEventListener('click', () => {
      void checkPairing()
      void refresh()
    })
    showConnection()
    showSchedule()
    showLocal()
    render(null, { message: 'Check the settings above before saving.' })
    byId('settings').hidden = byId('reading').hidden = byId('pairing').hidden = advanced.hidden = false
    void householdSettings()
    void checkPairing()
    void refresh()
    // Re-read cached bridge state only. The UI never schedules a Pod test.
    setInterval(refresh, 15_000)
  }

  async function companion() {
    const unlock = byId('unlock')
    const result = byId('access-result')
    const panel = byId('reading')
    unlock.hidden = false
    byId('reading-title').hidden = true
    byId('siri-url').textContent = new URL('/tank.json', location.href).href
    const refresh = async () => {
      if (!appKey) return
      const response = await fetch('/state.json', {
        cache: 'no-store', credentials: 'omit', redirect: 'error',
        headers: { Authorization: `Bearer ${appKey}` }, signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) throw new Error(String(response.status))
      render(await response.json())
      unlock.hidden = true
      panel.hidden = false
      for (const id of ['reading-details', 'siri']) {
        const section = byId(id)
        if (section.parentElement !== root) {
          section.classList.add('material')
          section.open = true
          root.append(section)
        }
      }
    }
    const failed = error => {
      render(null)
      panel.hidden = true
      unlock.hidden = false
      const refused = ['401', '403'].includes(error.message)
      if (refused) appKey = undefined
      setText(result, error.message === '403' ? 'Check the saved address against the Harv link in Homebridge.'
        : refused ? 'Check your owner key.' : 'Harv lost the connection. Check local access in Homebridge.')
    }
    byId('access-form').addEventListener('submit', async event => {
      event.preventDefault()
      const input = byId('access-key')
      appKey = input.value.trim()
      input.value = ''
      if (!appKey) {
        setText(result, 'Check your owner key.')
        return
      }
      setText(result, '')
      await refresh().catch(failed)
    })
    setInterval(() => refresh().catch(failed), 15_000)
  }

  const theme = matchMedia('(prefers-color-scheme: dark)')
  const applyTheme = () => root.classList.toggle('dark', theme.matches)
  theme.addEventListener('change', applyTheme)
  applyTheme()
  const load = async () => {
    const presentation = ui ? await ui.request('/presentation') : await (await fetch('/presentation')).json()
    freshnessMs = presentation.freshnessMs
    expiryMs = presentation.expiryMs
    applyPresentation(presentation)
    if (ui) await settings()
    else await companion()
    byId('loading').hidden = true
  }
  load().catch(() => { byId('loading').textContent = ui ? 'Couldn’t load settings. Reopen Harvest Pod settings.' : 'Harv lost the connection. Check local access in Homebridge.' })
})()
