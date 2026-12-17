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

  function ageWords(seconds) {
    if (seconds === null || seconds === undefined) return 'age unavailable'
    if (seconds < 60) return 'less than a minute ago'
    const minutes = Math.floor(seconds / 60)
    if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`
    const hours = Math.floor(minutes / 60)
    return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`
  }

  function render(reading, { preview = false, unavailable = 'Waiting for an observation' } = {}) {
    const { observation, meta, siri } = reading ?? {}
    const status = meta?.status ?? 'unavailable'
    gauge.dataset.status = rows.dataset.status = status === 'dead' ? 'unavailable' : status
    age.dataset.status = status
    const { ThermalBattery, TankTemp, HotWaterTemp, WaterFlow, HeatCall, HeatPump } = observation ?? {}
    const percent = ThermalBattery?.percent
    const gallons = ThermalBattery?.equivalentGallons
    const fill = Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : 0
    gauge.style.setProperty('--fill', `${fill}%`)
    setText(byId('charge'), Number.isFinite(percent) ? `${Math.round(percent)}%` : '—')
    setText(byId('gallons'), Number.isFinite(gallons) ? `${Math.round(gallons)} gal equivalent` : 'Equivalent gallons unavailable')
    const source = { 'logger-db': 'Logger', native: 'Pod' }[meta?.source] ?? 'Source unavailable'
    const ageLabel = { stale: 'Stale · ', dead: 'Expired · ' }[status] ?? ''
    const sourceUnavailable = reading?.reachable === false ? source + ' telemetry unavailable' : unavailable
    const words = status === 'unavailable' ? sourceUnavailable
      : `${preview ? 'Preview · ' : ''}${ageLabel}${source} · ${ageWords(meta.ageSeconds)}`
    setText(age, words)
    age.title = meta?.observedAt ?? ''
    // Keep the measured precision so rounding cannot hide a crossed safety bound.
    const temperature = (item) => Number.isFinite(item?.fahrenheit) ? `${item.fahrenheit} °F` : absent
    const flow = WaterFlow?.gallonsPerMinute
    const pumpStatus = siri?.heat_pump_status
    const pumpRunning = pumpStatus === 'running'
    const pumpLabels = { running: 'Running', idle: 'Idle', stale: 'Status stale' }
    const display = {
      TankTemp: temperature(TankTemp), HotWaterTemp: temperature(HotWaterTemp),
      WaterFlow: Number.isFinite(flow) ? `${flow.toFixed(2)} gpm` : absent,
      HeatCall: HeatCall?.active === true ? 'Heating requested' : HeatCall?.label ?? absent,
      HeatPump: status === 'dead' ? 'Status expired' : pumpLabels[pumpStatus] ?? absent,
    }
    for (const [key, { row, value, wattage }] of activeRows) {
      setText(value, display[key] ?? absent)
      if (wattage) {
        const hasWatts = pumpRunning && Number.isFinite(HeatPump?.watts)
        setText(wattage, hasWatts ? ` ${Math.round(HeatPump.watts)} W` : '')
        wattage.hidden = !hasWatts
      }
      const heating = (key === 'HeatCall' && HeatCall?.active === true) || (key === 'HeatPump' && pumpRunning)
      row.dataset.active = String(status === 'fresh' && heating)
    }
    setText(byId('sentence'), siri?.sentence ?? 'Waiting for a tank reading.')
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
    byId('settings').hidden = byId('pairing').hidden = byId('siri').hidden = false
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
      else if (value !== undefined) input.value = value
    }
    form.elements.transport.value = saved.transport ?? (saved.dbPath ? 'logger-db' : 'native')
    let update = Promise.resolve()
    let checking = false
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
    const showFields = () => {
      const native = form.elements.transport.value === 'native'
      byId('native-fields').hidden = !native
      byId('logger-fields').hidden = native
      for (const input of [form.elements.galPerShower, form.elements.galPerBath]) {
        input.setCustomValidity(input.valueAsNumber === 0 ? 'Enter an amount greater than zero.' : '')
      }
      const data = values()
      byId('siri-url').textContent = `http://${data.listenerAddress || '127.0.0.1'}:${data.listenerPort ?? 8932}/tank.json`
    }
    const stage = () => {
      showFields()
      if (!form.checkValidity()) return
      const config = values()
      update = update.catch(() => {}).then(() => ui.updatePluginConfig([config, ...blocks.slice(1)]))
      update.catch(() => { byId('connection-result').textContent = 'Settings could not be updated.' })
      return update
    }
    showFields()
    form.addEventListener('change', stage)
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
      button.disabled = checking = true
      // Discard any live response started before this connection preview.
      liveRequest++
      const source = form.elements.transport.value === 'logger-db' ? 'the logger' : 'the Pod'
      byId('connection-result').textContent = `Reading ${source}…`
      try {
        const reading = await ui.request('/preview', values())
        const expired = reading.meta?.status === 'dead'
        if (reading.observation || expired) {
          showingPreview = true
          returnLive.hidden = !saved.listenerEnabled
          render(reading, { preview: true })
        }
        const result = reading.observation ? 'Observation received. Save in Homebridge to keep your settings.'
          : expired ? 'The last observation has expired.' : 'No observation yet.'
        byId('connection-result').textContent = reading.failure?.message ?? result
      } catch {
        byId('connection-result').textContent = 'Could not complete the connection check.'
      } finally {
        button.disabled = checking = false
      }
    })
    const refresh = async () => {
      if (checking || showingPreview || !saved.listenerEnabled) return
      const request = ++liveRequest
      const reading = await ui.request('/dashboard', saved).catch(() => null)
      if (request === liveRequest) render(reading, { unavailable: 'Live readings unavailable' })
    }
    returnLive.addEventListener('click', () => {
      showingPreview = false
      returnLive.hidden = true
      render(null)
      void refresh()
    })
    if (saved.listenerEnabled) {
      void refresh()
      setInterval(refresh, 15_000)
    } else {
      render(null, { unavailable: 'Test Connection to load a reading' })
    }
    try {
      const pairing = await ui.request('/pairing')
      if (pairing.status === 'ready') {
        byId('pairing-instructions').textContent = 'Open Add Accessory in Apple Home and scan this child bridge QR code.'
        byId('bridge-qr').src = pairing.image
        byId('bridge-qr').hidden = byId('numeric-fallback').hidden = false
        byId('pairing-code').textContent = pairing.fallback
      } else if (pairing.status === 'paired') {
        byId('pairing-instructions').textContent = 'Your child bridge is paired. Place the six accessories together and favorite Thermal Battery first.'
      } else if (pairing.status === 'pending') {
        byId('pairing-instructions').textContent = 'Wait for the child bridge to start. Then scan its QR code in Homebridge or reopen these settings.'
      }
    } catch {
      // Homebridge's own child bridge QR stays available in its pairing UI.
    }
  }

  async function companion() {
    byId('unlock').hidden = false
    byId('siri-url').textContent = new URL('/tank.json', location.href).href
    const refresh = async () => {
      if (!appKey) return
      const response = await fetch('/state.json', { headers: { Authorization: `Bearer ${appKey}` } })
      if (!response.ok) throw new Error('Owner access key rejected.')
      render(await response.json())
    }
    byId('access-form').addEventListener('submit', async (event) => {
      event.preventDefault()
      const input = byId('access-key')
      appKey = input.value
      try {
        await refresh()
        input.value = ''
        byId('unlock').hidden = true
        byId('siri').hidden = false
      } catch {
        appKey = undefined
        byId('age').textContent = 'Connection failed. Check your owner access key.'
      }
    })
    setInterval(() => {
      refresh().catch(() => {
        render(null)
        byId('age').textContent = 'Connection interrupted.'
      })
    }, 15_000)
  }

  const theme = matchMedia('(prefers-color-scheme: dark)')
  const applyTheme = () => root.classList.toggle('dark', theme.matches)
  theme.addEventListener('change', applyTheme)
  applyTheme()
  const load = async () => {
    const presentation = ui ? await ui.request('/presentation') : await (await fetch('/presentation')).json()
    applyPresentation(presentation)
    if (ui) await settings()
    else await companion()
  }
  load().catch(() => { byId('age').textContent = 'Harvest Pod could not load.' })
})()
