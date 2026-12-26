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
    const { ink, paper, heatGradient, waterGradient } = tokens.color
    const { backdrop } = material
    const css = {
      ink, paper,
      family: `-apple-system, "${type.appleFamily}", "${type.otherFamily}", system-ui, sans-serif`,
      'hero-min': `${type.hero.sizePt.min}px`, 'hero-max': `${type.hero.sizePt.max}px`,
      label: `${type.label.sizePt}pt`,
      shadow: `${material.shadow.offsetXPx}px ${material.shadow.offsetYPx}px ${material.shadow.blurPx}px color-mix(in srgb, var(--ink) ${material.shadow.opacity * 100}%, transparent)`,
      'heat-low': heatGradient.lowCharge,
      'heat-high': heatGradient.highCharge,
      'water-light': waterGradient.surface,
      'water-mid': waterGradient.middle,
      'water-deep': waterGradient.deep,
      'vessel-radius': `${radiusPx.vessel}px`, 'card-radius': `${radiusPx.card}px`,
      'inner-radius': `${radiusPx.cardMinimum}px`, 'chip-radius': `${radiusPx.chip}px`,
      grid: `${spacingGridPt}px`,
      'hero-weight': type.hero.weight,
      tracking: `${type.label.trackingEm}em`,
      backdrop: `saturate(${backdrop.saturation}) blur(${backdrop.blurPx}px)`,
      'liquid-motion': `${(motion.durationMs.min + motion.durationMs.max) / 2}ms ${motion.easing}`,
      frost: `saturate(${freshness.stale.saturation}) opacity(${freshness.stale.opacity})`,
    }
    for (const [name, value] of Object.entries(css)) root.style.setProperty(`--${name}`, value)
    for (const instrument of instruments) {
      if (instrument.icon === 'vessel') {
        byId('vessel-title').textContent = instrument.name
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
      name.textContent = instrument.name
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
      if (logger) return 'Check the app password in the logger that reads the Pod.'
      return code === 'pod_login_required'
        ? "The Pod now asks for an app password. Create one in the Pod console and paste it in Harv's settings."
        : "The Pod refused the app password. Check the app password in Harv's settings and try again."
    }
    if (code === 'busy') return 'Wait five minutes before the next Pod check.'
    if (code === 'invalid_config') return logger ? 'Enter the full path to the logger database.' : 'Enter the local Pod address without a path.'
    if (code === 'network_error') return 'Check that Homebridge can reach the Pod address on your network.'
    if (code === 'logger_unavailable') return 'Check the database path as seen from Homebridge.'
    if (code === 'logger_unreadable' || code === 'sqlite_error') return 'Select a readable Harvest database with a pod_status table.'
    if (code === 'api_drift') {
      if (/HTTP (401|403)\./.test(reading.failure.message ?? '')) return 'The Pod refused the read. Check network access to your Pod.'
      return 'Check the Pod observation time and the Homebridge log.'
    }
    if (['stale', 'dead'].includes(reading?.meta?.status)) {
      return logger ? 'Check when the logger last wrote a sample.' : 'Check the observation time on the Pod.'
    }
    if (!reading?.observation) return logger ? 'Check for a recent row in the logger database.' : 'Check the latest Pod poll in the Homebridge log.'
    return ''
  }

  function health(reading, preview) {
    const { meta, observation, recentQuality = [] } = reading ?? {}
    const logger = meta?.source === 'logger-db'
    byId('health').hidden = false
    const sensors = [observation?.ThermalBattery?.percent, observation?.TankTemp?.fahrenheit,
      observation?.HotWaterTemp?.fahrenheit, observation?.WaterFlow?.gallonsPerMinute,
      observation?.HeatCall?.active, observation?.HeatPump?.running]
    const present = sensors.filter(value => Number.isFinite(value) || typeof value === 'boolean').length
    setText(byId('sensors'), observation ? `${present} of 6 reporting · ${meta.status}` : absent)
    setText(byId('source'), (preview ? 'Preview · ' : '') + (logger ? 'Logger database' : meta?.source === 'native' ? 'Native Pod' : absent))
    setText(byId('last-good'), meta?.observedAt ? meta.observedAt.replace('.000Z', 'Z').replace('T', ' ').replace('Z', ' UTC') : absent)
    setText(byId('elapsed'), ageWords(meta?.ageSeconds))
    const sum = key => recentQuality.reduce((total, sample) => total + sample[key], 0)
    const count = Array.isArray(recentQuality) && recentQuality.every(sample =>
      whole(sample?.total, 1000) && whole(sample.available, sample.total)) ? recentQuality.length : 0
    setText(byId('quality'), count ? `${sum('available')} of ${sum('total')} available across ${count} ${count === 1 ? 'reading' : 'readings'} at sampling` : absent)
    setText(byId('next-action'), reading ? nextAction(reading, logger) : '')
  }

  function showPollingDeadline(meta, preview) {
    // Use the source observation even if a successful poll returns it again.
    const deadline = new Date(Date.parse(meta?.observedAt) + freshnessMs)
    const target = byId('poll-deadline')
    if (meta?.status === 'unavailable' || !Number.isFinite(deadline.getTime())) {
      setText(target, 'I need a current reading to show when it goes stale.')
      return
    }
    const time = deadline.toISOString().replace('.000Z', 'Z').replace('T', ' ').replace('Z', ' UTC')
    const reading = preview ? 'preview' : 'bridge reading'
    const state = meta.status === 'fresh' ? 'stays fresh through' : 'went stale after'
    setText(target, `My ${reading} ${state} ${time}.`)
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

  function render(reading, { preview = false, unavailable = 'Waiting for an observation' } = {}) {
    // Older snapshots can claim freshness after their source age has expired.
    // Suppress their current-tense summary along with the estimates.
    const clock = reading?.meta
    if (clock?.status === 'fresh' || clock?.status === 'stale') {
      const seconds = clock.ageSeconds
      const band = !whole(seconds, 8.64e12) ? 'unavailable' : seconds >= 3600 ? 'dead'
        : seconds * 1000 > freshnessMs ? 'stale' : clock.status
      if (band !== clock.status) {
        reading = { ...reading, meta: { ...clock, status: band }, siri: null,
          observation: band === 'stale' ? reading.observation : null }
      }
    }
    const { observation, meta, siri } = reading ?? {}
    const status = meta?.status ?? 'unavailable'
    gauge.dataset.status = rows.dataset.status = status === 'dead' ? 'unavailable' : status
    age.dataset.status = status
    const { ThermalBattery, TankTemp, HotWaterTemp, WaterFlow, HeatCall, HeatPump } =
      (status === 'fresh' || status === 'stale' ? observation : null) ?? {}
    if (ui) showPollingDeadline(meta, preview)
    if (reading || !byId('health').hidden) health(reading, preview)
    const fresh = status === 'fresh'
    const candidate = reading?.answers?.comfort_ledger
    const ledger = typeof candidate?.coast_tonight?.sentence === 'string' &&
      ['morning_sentence', 'vacation_sentence', 'schedule_sentence'].every(field => typeof candidate[field] === 'string') ? candidate : null
    byId('comfort').hidden = !ledger
    if (ledger) {
      const forecast = ledger.coast_tonight
      setText(byId('comfort-coast'), fresh ? forecast.sentence : 'I need a fresh tank reading to estimate tonight.')
      setText(byId('comfort-morning'), fresh ? ledger.morning_sentence : absent)
      setText(byId('comfort-vacation'), fresh ? ledger.vacation_sentence : "I can't read a vacation hold. I need a fresh reading to show equipment status.")
      setText(byId('comfort-schedule'), fresh ? ledger.schedule_sentence : absent)
    }
    const refill = reading?.answers?.time_to_full
    const minutes = refill?.minutes_to_full
    const baths = reading?.answers?.showers_available?.baths_available
    setText(byId('refill'), !fresh || !whole(minutes, 7 * 24 * 60) ? absent
      : minutes === 0 ? 'Comfortably full' : `≈ ${minutes} min${refill.charging ? '' : ' once charging'}`)
    setText(byId('baths'), fresh && whole(baths, 2000) ? `≈ ${baths}` : absent)
    const percent = ThermalBattery?.percent
    const gallons = ThermalBattery?.equivalentGallons
    const fill = inRange(percent, 0, 100) ? percent : 0
    gauge.style.setProperty('--fill', `${fill}%`)
    setText(byId('charge'), inRange(percent, 0, 100) ? `${Math.round(percent)}%` : '–')
    const source = { 'logger-db': 'Logger', native: 'Pod' }[meta?.source] ?? 'Source unavailable'
    const ageLabel = { stale: 'Stale · ', dead: 'Expired · ' }[status] ?? ''
    const sourceUnavailable = reading?.reachable === false ? source + ' telemetry unavailable' : unavailable
    const words = status === 'unavailable' ? sourceUnavailable
      : `${preview ? 'Preview · ' : ''}${ageLabel}${source} · ${ageWords(meta.ageSeconds)}`
    setText(age, words)
    age.title = meta?.observedAt ?? ''
    // Reformat the same observation without resetting its age or safety decisions.
    updateUnits = () => {
      setText(byId('sentence'), metric
        ? summary.replace(/(-?\d+(?:\.\d+)?) degrees Fahrenheit/g,
          (_, f) => Number(((Number(f) - 32) * 5 / 9).toFixed(2)) + ' degrees Celsius')
        : summary)
      if (ui) {
        const safety = siri?.temperature_safety
        const threshold = f => !Number.isFinite(f) ? 'the recommended limit' : metric ? `${Number(((f - 32) * 5 / 9).toFixed(2))} °C` : `${f} °F`
        const notes = []
        if (fresh && safety?.tank_at_or_below_floor === true) notes.push(`Tank at or below ${threshold(safety.storage_floor_f)}.`)
        if (fresh && safety?.mixed_above_ceiling === true) notes.push(`Hot water above ${threshold(safety.delivery_ceiling_f)}.`)
        const action = nextAction(reading, meta?.source === 'logger-db')
        setText(byId('glance-summary'), meta?.thermalNotice || notes.join(' ') || action || (fresh
          ? 'Reading details and temperature guidance.' : 'Reading unavailable.'))
      }
      const factor = metric ? 3.785411784 : 1
      const volume = metric ? 'L' : 'gal'
      const reference = metric ? '43.33 °C' : '110 °F'
      setText(byId('gallons'), inRange(gallons, 0, 2000) &&
        (ThermalBattery.capacityEquivalentGallons == null || gallons <= ThermalBattery.capacityEquivalentGallons)
        ? `${Number((gallons * factor).toFixed(1))} ${volume} ${fresh ? 'left' : 'at last read'} · ${reference} equivalent`
        : metric ? 'Equivalent liters unavailable' : 'Equivalent gallons unavailable')
      const temperature = (f) => !inRange(f, -40, 250) ? absent
        : metric ? `${((f - 32) * 5 / 9).toFixed(2)} °C` : `${f} °F`
      const probes = observation?.thermalEvidence
      setText(byId('pipe-probes'), (fresh || status === 'stale') && (probes?.T1 != null || probes?.T10 != null)
        ? `Tank top (T4). Pipe probes · T1 ${temperature(probes.T1)} · T10 ${temperature(probes.T10)}` : '')
      const flow = WaterFlow?.gallonsPerMinute
      const values = {
        TankTemp: temperature(TankTemp?.fahrenheit),
        HotWaterTemp: temperature(HotWaterTemp?.fahrenheit),
        WaterFlow: inRange(flow, 0, 64) ? `${(flow * factor).toFixed(2)} ${metric ? 'L/min' : 'gpm'}` : absent,
      }
      for (const [key, value] of Object.entries(values)) {
        if (activeRows.has(key)) setText(activeRows.get(key).value, value)
      }
    }
    const pumpStatus = siri?.heat_pump_status
    const pumpRunning = fresh && pumpStatus === 'running'
    const pumpLabels = { running: 'Running', idle: 'Idle', stale: 'Status stale' }
    const display = {
      HeatCall: HeatCall?.active === true ? 'Heating requested' : HeatCall?.label ?? absent,
      HeatPump: status === 'dead' ? 'Status expired' : status === 'stale' ? 'Status stale'
        : fresh ? pumpLabels[pumpStatus] ?? absent : absent,
    }
    setText(byId('pump-status'), display.HeatPump)
    for (const [key, { row, value, wattage }] of activeRows) {
      if (key in display) setText(value, display[key] ?? absent)
      if (wattage) {
        const hasWatts = pumpRunning && inRange(HeatPump?.watts, 0, 30000)
        setText(wattage, hasWatts ? ` ${Math.round(HeatPump.watts)} W` : '')
        wattage.hidden = !hasWatts
      }
      const heating = (key === 'HeatCall' && HeatCall?.active === true) || (key === 'HeatPump' && pumpRunning)
      row.dataset.active = String(status === 'fresh' && heating)
    }
    const outlook = fresh && minutes === 0 ? 'My tank is comfortably full.'
      : fresh && refill?.charging === true ? 'The heat pump is charging me up.' : null
    const pumpNote = pumpStatus === 'unavailable' ? siri?.heat_pump_sentence : null
    const temperatureNote = TankTemp?.fahrenheit != null || HotWaterTemp?.fahrenheit != null
      ? siri?.temperature_safety?.sentence : null
    const summary = outlook && !meta?.thermalNotice ? [outlook, pumpNote, temperatureNote].filter(Boolean).join(' ')
      : siri?.sentence ?? 'Waiting for a tank reading.'
    updateUnits()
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
        reference.textContent = id.slice(-8)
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
        return 'Household key generated.'
      })
    })
    await change(async () => {
      keys = await ui.request('/household-keys')
      return keys.length === 0 ? 'No household keys yet.' : ''
    })
  }

  async function settings() {
    root.classList.add('settings-mode')
    byId('setup').hidden = byId('settings').hidden = byId('pairing').hidden = byId('siri').hidden = false
    byId('app-card').hidden = byId('glance-pump').hidden = false
    byId('reading-details').open = byId('siri').open = byId('sentence-panel').open = false
    const appSettings = byId('app-settings')
    const appLink = byId('open-app')
    const appStatus = byId('app-status')
    appSettings.addEventListener('click', () => {
      const details = byId('local-app-settings')
      details.open = true
      details.querySelector('summary').focus()
    })
    const showApp = proof => {
      const unavailable = message => {
        appLink.hidden = true
        appLink.removeAttribute('href')
        appSettings.hidden = false
        setText(appStatus, message)
      }
      setText(appSettings, 'App settings')
      if (!proof) {
        unavailable('Could not check the app. Check the child bridge in Homebridge.')
        return
      }
      if (!proof.access) {
        setText(appSettings, 'Set up Harv')
        unavailable('Enable the local app to see the running bridge here.')
        return
      }
      if (!proof.appUrl) {
        unavailable('App unavailable. Check your saved settings and restart the child bridge.')
        return
      }
      const url = new URL(proof.appUrl)
      const loopback = url.hostname.startsWith('127.')
      const localBrowser = location.hostname === 'localhost' || location.hostname.startsWith('127.')
      if (loopback && !localBrowser) {
        unavailable('Ready on the Homebridge computer. Set its network address for other devices.')
        return
      }
      appLink.href = url.href
      appLink.hidden = false
      appSettings.hidden = true
      setText(appStatus, loopback ? 'Ready on the Homebridge computer.' : 'Ready on your local network.')
    }
    const settingsLink = byId('settings-link')
    settingsLink.hidden = false
    settingsLink.addEventListener('click', (event) => {
      event.preventDefault()
      byId('settings-title').focus()
    })
    // Strip the retired credential before dashboard reads, previews and saves.
    // Copy each block so opening settings alone never edits Homebridge's config.
    const blocks = (await ui.getPluginConfig()).map(({ labelPassword, ...config }) => config)
    const saved = blocks[0] ?? { platform: 'HarvestPod', name: 'Harvest Pod' }
    void householdSettings()
    for (const input of form.querySelectorAll('[name]')) {
      const value = saved[input.name]
      if (input.type === 'checkbox') input.checked = value === true
      else if (input.name === 'pollIntervalSeconds' && Number.isInteger(value) && value < 300) input.value = 300
      else if (value !== undefined) input.value = value
    }
    form.elements.transport.value = saved.transport ?? (saved.dbPath ? 'logger-db' : 'native')
    let update = Promise.resolve()
    let showingPreview = false
    let liveRequest = 0
    const returnLive = byId('return-live')
    const values = () => {
      const config = { ...saved }
      for (const input of form.querySelectorAll('[name]')) {
        if (input.type === 'checkbox') config[input.name] = input.checked
        else if (input.value === '') delete config[input.name]
        else config[input.name] = input.type === 'number' ? input.valueAsNumber : input.value
      }
      return config
    }
    const podSettings = byId('pod-settings')
    const passwordHint = byId('pod-password-hint').textContent
    const showFields = (initial = false) => {
      const native = form.elements.transport.value === 'native'
      if (initial || byId('pod-summary').hidden !== native) {
        byId('pod-summary').hidden = native
        podSettings.open = native || Boolean(form.elements.host.value)
        if (native) byId('pod-slot').append(podSettings)
        else byId('local-app-settings').before(podSettings)
        byId('pod-slot').hidden = !native
        if (native) byId('native-fields').append(byId('pod-login'))
        else podSettings.before(byId('pod-login'))
        byId('pod-identity').hidden = !native
        setText(byId('pod-password-hint'), native ? passwordHint
          : 'Use this field if your logger reads the app password from Homebridge. Otherwise, set it in the logger.')
      }
      setText(byId('host-hint'), native ? 'Enter your Pod’s address on your home network.'
        : 'Optional. If your logger lacks tank-top temperature, Harv can check a reachable Pod.')
      byId('logger-fields').hidden = native
      for (const input of [form.elements.galPerShower, form.elements.galPerBath]) {
        input.setCustomValidity(input.value && !inRange(input.valueAsNumber, 1, 2000) ? 'Enter 1 to 2,000 gallons.' : '')
      }
      const warns = form.elements.pollIntervalSeconds.valueAsNumber >= freshnessMs / 1000
      setText(byId('poll-warning'), warns
        ? 'This interval is unsuitable for continuous HomeKit availability. HomeKit can show No Response until a fresh reading arrives.'
        : '')
      const data = values()
      const base = `http://${data.listenerAddress || '127.0.0.1'}:${data.listenerPort ?? 8932}/`
      for (const [id, path] of Object.entries({ dashboard: '', glance: 'pwa/', mcp: 'mcp', siri: 'tank.json' })) {
        setText(byId(id + '-url'), form.elements.listenerPort.validity.valid ? base + path : absent)
      }
    }
    const step = (id, state, message) => {
      const target = byId(id + '-state')
      target.dataset.state = state
      setText(target, message)
    }
    let revision = 0
    let lastLive = null
    let previewTimer
    const clearPreview = () => {
      clearTimeout(previewTimer)
      showingPreview = false
      returnLive.hidden = true
      byId('poll-timing').hidden = true
      setText(byId('poll-timing'), '')
      render(lastLive)
    }
    const invalidate = () => {
      // An edit can land while either request is still in flight.
      revision++
      clearPreview()
      step('test', 'pending', 'Changed. Choose Test Connection again.')
      step('save', 'pending', 'Unsaved. Choose Save in Homebridge.')
      setText(byId('connection-result'), 'Changed. Test the connection and save in Homebridge.')
      showFields()
    }
    form.addEventListener('invalid', (event) => {
      const details = event.target.closest('details')
      if (details) details.open = true
    }, true)
    const stage = () => {
      invalidate()
      if (!form.checkValidity()) {
        step('save', 'attention', 'Correct the highlighted field before saving.')
        setText(byId('connection-result'), 'Correct the highlighted field before saving.')
        return
      }
      const config = values()
      update = update.catch(() => {}).then(() => ui.updatePluginConfig([config, ...blocks.slice(1)]))
      const staged = revision
      update.catch(() => {
        if (staged === revision) step('save', 'attention', 'Homebridge did not accept the edit. Reopen settings.')
      })
      return update
    }
    showFields(true)
    // Homebridge Save is outside the iframe and can run before change on blur.
    form.addEventListener('input', event => {
      if (event.target === form.elements.podAppPassword) stage()
      else invalidate()
    })
    form.addEventListener('change', event => {
      if (event.target !== form.elements.podAppPassword) stage()
    })
    form.addEventListener('submit', (event) => event.preventDefault())
    const ownerKey = byId('owner-key')
    const toggleKey = byId('toggle-key')
    const showOwnerKey = (show) => {
      ownerKey.type = show ? 'text' : 'password'
      toggleKey.textContent = show ? 'Hide key' : 'Show key'
    }
    toggleKey.addEventListener('click', () => showOwnerKey(ownerKey.type === 'password'))
    byId('generate-key').addEventListener('click', async (event) => {
      const button = event.currentTarget
      const result = byId('owner-key-result')
      button.disabled = true
      try {
        ownerKey.value = await ui.request('/new-key')
        const staged = stage()
        if (!staged) {
          result.textContent = 'Fix the highlighted settings before saving the new key.'
          form.reportValidity()
          return
        }
        await staged
        ownerKey.focus()
        result.textContent = 'Owner key generated. Save in Homebridge and restart the child bridge to apply it.'
      } catch {
        result.textContent = 'Could not prepare a new owner key.'
      } finally {
        button.disabled = false
      }
    })
    byId('test-connection').addEventListener('click', async (event) => {
      if (!form.reportValidity()) return
      const button = event.currentTarget
      button.disabled = true
      const tested = revision
      clearPreview()
      const logger = form.elements.transport.value === 'logger-db'
      const result = byId('connection-result')
      step('test', 'pending', 'Checking…')
      setText(result, logger ? 'Reading the logger…' : 'Reading the Pod…')
      try {
        const reading = await ui.request('/preview', values())
        if (tested !== revision) return
        const timing = reading.polling
        if (timing) {
          const { intervalSeconds, sourceLagMs, readDurationMs, nextDelaySeconds, retryDelaySeconds } = timing
          const seconds = ms => Math.ceil(ms / 1000)
          const run = sourceLagMs === null ? null : sourceLagMs + nextDelaySeconds * 1000 + readDurationMs
          const retry = run === null ? null : run + retryDelaySeconds * 1000 + readDurationMs
          const lag = sourceLagMs === null ? 'unavailable' : `${seconds(sourceLagMs)} s`
          const estimate = run === null ? 'I need a source timestamp to estimate reading age.'
            : `Without a new observation, my age at the next completed read could be ${seconds(run)} s and after one further retry ${seconds(retry)} s.` +
              (run > freshnessMs ? ' With this lag and read time, the cadence exceeds freshness.'
                : retry > freshnessMs ? ' A failed read and retry could exceed freshness.' : '')
          const target = byId('poll-timing')
          setText(target, `Preview timing · source lag ${lag}, read time ${seconds(readDurationMs)} s. Starting from ${intervalSeconds} s, the next wait is ${nextDelaySeconds} s. If that read fails or is expired, the following retry waits ${retryDelaySeconds} s (up to 3600 s). ${estimate} This estimate assumes the same read time and starts from the base interval. Actual bridge retry timing may differ.`)
          target.hidden = false
          showingPreview = true
          returnLive.hidden = false
        }
        const action = nextAction(reading, logger)
        step('test', action ? 'attention' : 'complete', action || 'Connected.')
        setText(result, action || 'I received a fresh preview. Save in Homebridge to keep these settings.')
        if (reading.observation || reading.meta?.status === 'dead') {
          showingPreview = true
          returnLive.hidden = false
          // A preview is a single sample. Age it locally, without another read.
          const started = performance.now()
          const display = () => {
            const ageMs = (timing?.sourceLagMs ?? reading.meta.ageSeconds * 1000) + performance.now() - started
            const ageSeconds = Math.floor(ageMs / 1000)
            const expired = reading.meta.status === 'dead' || ageMs >= 3600_000
            const stale = reading.meta.status === 'stale' || ageMs > freshnessMs
            const meta = { ...reading.meta, ageSeconds, status: expired ? 'dead' : stale ? 'stale' : 'fresh' }
            const siri = stale || expired ? {
              heat_pump_status: 'stale',
              sentence: `My preview ${expired ? 'has expired' : 'is stale'}. I need a fresh reading to estimate what’s left.`,
            } : reading.siri
            const observation = expired ? null : reading.observation
            render({ ...reading, observation, meta, siri }, { preview: true })
            if (stale || expired) {
              const action = nextAction({ meta }, logger)
              step('test', 'attention', action)
              setText(result, action)
            }
            previewTimer = setTimeout(display, 1000)
          }
          display()
        } else if (timing) {
          render(reading, { preview: true })
        }
      } catch {
        if (tested !== revision) return
        const message = 'The settings server did not return a preview. Reopen Harvest Pod settings.'
        step('test', 'attention', message)
        setText(result, message)
      } finally {
        button.disabled = false
      }
    })
    const refresh = async () => {
      const atRevision = revision
      const request = ++liveRequest
      const proof = await ui.request('/setup', values()).catch(() => null)
      if (request !== liveRequest) return
      const live = proof?.reading
      const child = proof?.child && live?.childBridge === true && live.meta?.source === proof.source
      // A response for a previous draft can still describe the running
      // bridge, but it cannot prove a newer draft has been saved.
      if (atRevision === revision) {
        if (proof?.saved) step('save', 'complete', 'Saved in Homebridge.')
        else if (!proof) step('save', 'attention', 'Reopen settings to verify the saved configuration.')
        else if (byId('save-state').dataset.state !== 'attention') step('save', 'pending', 'Unsaved. Choose Save in Homebridge.')
      }
      const reason = !proof ? 'Check the child bridge in Homebridge.'
        : !proof.child ? 'Enable Child Bridge for Harvest Pod.'
        : !proof.access ? 'Unverified. Enable local access to see bridge readings.'
        : 'Unverified. Check Harvest Pod’s child bridge status in Homebridge.'
      step('bridge', child ? 'complete' : 'attention', child ? 'Running.' : reason)
      const first = child && live.firstFreshAt
      step('fresh', first ? 'complete' : 'pending', first ? first
        : child ? nextAction(live, proof.source === 'logger-db') || 'Waiting for the next bridge reading.' : 'Waiting for a verified child bridge.')
      lastLive = live ?? null
      showApp(proof)
      if (!showingPreview) render(lastLive, { unavailable: live ? 'No current reading' : 'Live reading unavailable · Test Connection below' })
    }
    returnLive.addEventListener('click', () => {
      clearPreview()
      setText(byId('connection-result'), '')
      void refresh()
    })
    void refresh()
    // Re-read cached bridge state only. The UI never schedules a Pod test.
    setInterval(refresh, 15_000)
    let pairingRequest = 0
    const checkPairing = async () => {
      const request = ++pairingRequest
      byId('bridge-qr').hidden = byId('numeric-fallback').hidden = true
      byId('bridge-qr').removeAttribute('src')
      setText(byId('pairing-code'), '')
      try {
        const pairing = await ui.request('/pairing')
        if (request !== pairingRequest) return
        step('pair', 'pending', 'Enable the child bridge to get its QR code.')
        setText(byId('pairing-instructions'), 'Enable Child Bridge for Harvest Pod in Homebridge.')
        if (pairing.status === 'ready') {
          step('pair', 'pending', 'Scan the child bridge QR below in Apple Home.')
          byId('pairing-instructions').textContent = 'Open Add Accessory in Apple Home and scan this child bridge QR code.'
          byId('bridge-qr').src = pairing.image
          byId('bridge-qr').hidden = byId('numeric-fallback').hidden = false
          byId('pairing-code').textContent = pairing.fallback
        } else if (pairing.status === 'paired') {
          step('pair', 'complete', 'Paired.')
          byId('pairing-instructions').textContent = 'Your child bridge is paired. Place the six accessories together and favorite Thermal Battery first.'
        } else if (pairing.status === 'pending') {
          step('pair', 'pending', 'Open the child bridge QR in Homebridge.')
          byId('pairing-instructions').textContent = 'Open the child bridge in Homebridge to scan its QR code.'
        }
      } catch {
        if (request !== pairingRequest) return
        const action = 'Check pairing in the Homebridge child bridge panel.'
        step('pair', 'attention', action)
        setText(byId('pairing-instructions'), action)
      }
    }
    void checkPairing()
    byId('check-setup').addEventListener('click', async event => {
      const button = event.currentTarget
      button.disabled = true
      await Promise.all([refresh(), checkPairing()])
      button.disabled = false
    })
  }

  async function companion() {
    byId('unlock').hidden = false
    byId('siri-url').textContent = new URL('/tank.json', location.href).href
    const refresh = async () => {
      if (!appKey) return
      const response = await fetch('/state.json', {
        cache: 'no-store', credentials: 'omit', redirect: 'error',
        headers: { Authorization: `Bearer ${appKey}` }, signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) throw new Error(String(response.status))
      render(await response.json())
    }
    byId('access-form').addEventListener('submit', async (event) => {
      event.preventDefault()
      const input = byId('access-key')
      appKey = input.value.trim()
      input.value = ''
      if (!appKey) {
        setText(age, 'Enter the owner key from Harvest Pod settings.')
        return
      }
      try {
        await refresh()
        byId('unlock').hidden = true
        byId('siri').hidden = false
      } catch (error) {
        appKey = undefined
        byId('age').textContent = ['401', '403'].includes(error.message) ? 'Enter the owner key from Harvest Pod settings.'
          : 'I couldn’t reach the bridge. Check the local listener in Homebridge.'
      }
    })
    setInterval(() => {
      refresh().catch(error => {
        render(null)
        if (error.message === '401') {
          appKey = undefined
          byId('unlock').hidden = false
          byId('age').textContent = 'Reconnect using the local access key in Harvest Pod settings.'
        } else byId('age').textContent = 'I lost the bridge reading. Check the local listener in Homebridge.'
      })
    }, 15_000)
  }

  const theme = matchMedia('(prefers-color-scheme: dark)')
  const applyTheme = () => root.classList.toggle('dark', theme.matches)
  theme.addEventListener('change', applyTheme)
  applyTheme()
  const load = async () => {
    const presentation = ui ? await ui.request('/presentation') : await (await fetch('/presentation')).json()
    freshnessMs = presentation.freshnessMs
    applyPresentation(presentation)
    if (ui) await settings()
    else await companion()
  }
  load().catch(() => { byId('age').textContent = 'I couldn’t load the display settings. Reload this page.' })
})()
