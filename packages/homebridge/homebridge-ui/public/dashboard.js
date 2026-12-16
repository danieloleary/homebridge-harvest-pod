(() => {
  const byId = (id) => document.getElementById(id)
  const root = document.querySelector('.harvest')
  const gauge = root.querySelector('.gauge')
  const rows = byId('instruments')
  const ui = window.homebridge
  const form = byId('settings-form')
  const absent = 'Unavailable'
  const activeRows = new Map()
  let appKey

  const icons = {
    'tank-thermometer': 'M11 4a2 2 0 0 0-4 0v9a4 4 0 1 0 4 0V4Zm-2 5v7m7-10h4v11h-4',
    'water-thermometer': 'M11 4a2 2 0 0 0-4 0v9a4 4 0 1 0 4 0V4Zm-2 5v7m9-2c1.6 2 2.8 3.2 2.8 4.6a2.8 2.8 0 0 1-5.6 0c0-1.4 1.2-2.6 2.8-4.6Z',
    'water-flow': 'M12 3c3.5 4.2 5 6.3 5 8.5a5 5 0 0 1-10 0c0-2.2 1.5-4.3 5-8.5ZM4 20h16',
    'heat-call': 'M2 15h4m12 0h4M8 13a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm8 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM9 13l6-6',
    'heat-pump': 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm7 3a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 5c-2 0-2-3-1-3s1 2 1 3Zm0 0c1-1 4 0 3 1s-2 0-3-1Zm0 0c1 2-1 4-2 3s1-2 2-3Z',
  }

  function color(value, opacity) {
    const channels = value.slice(1).match(/../g).map((pair) => parseInt(pair, 16))
    return `rgb(${channels.join(' ')} / ${opacity})`
  }

  function applyPresentation({ tokens, instruments }) {
    const { material, radiusPx, freshness, spacingGridPt, motion, type } = tokens
    const { ink, paper, heatGradient } = tokens.color
    const { cardSurface, darkSurface, backdrop, hairline, shadow, liquidHighlight } = material
    const css = {
      ink, paper,
      'heat-low': heatGradient.lowCharge, 'heat-high': heatGradient.highCharge,
      'heat-glow': color(heatGradient.highCharge, 0.28),
      'vessel-radius': `${radiusPx.vessel}px`, 'card-radius': `${radiusPx.card}px`,
      'inner-radius': `${radiusPx.cardMinimum}px`, 'chip-radius': `${radiusPx.chip}px`,
      grid: `${spacingGridPt}px`,
      'hero-min': `${type.hero.sizePt.min}pt`, 'hero-max': `${type.hero.sizePt.max}pt`,
      'hero-weight': type.hero.weight, 'label-size': `${type.label.sizePt}pt`,
      tracking: `${type.label.trackingEm}em`,
      surface: color(tokens.color[cardSurface.color], cardSurface.opacity),
      'dark-surface': color(tokens.color[darkSurface.color], darkSurface.opacity),
      backdrop: `saturate(${backdrop.saturation}) blur(${backdrop.blurPx}px)`,
      hairline: color(hairline.color, hairline.opacity), 'hairline-width': `${hairline.widthPx}px`,
      'soft-shadow': `${shadow.offsetXPx}px ${shadow.offsetYPx}px ${shadow.blurPx}px ${color(tokens.color[shadow.color], shadow.opacity)}`,
      'liquid-highlight': color(liquidHighlight.color, liquidHighlight.opacity),
      'liquid-highlight-filter': liquidHighlight.blurred ? 'blur(1.5px)' : 'none',
      'liquid-motion': `${(motion.durationMs.min + motion.durationMs.max) / 2}ms ${motion.easing}`,
      frost: `saturate(${freshness.stale.saturation}) opacity(${freshness.stale.opacity})`,
      divider: color(ink, 0.17), secondary: color(ink, 0.78),
    }
    for (const [name, value] of Object.entries(css)) root.style.setProperty(`--${name}`, value)
    for (const instrument of instruments) {
      if (instrument.icon === 'vessel') {
        byId('vessel-title').textContent = instrument.name
        continue
      }
      const row = document.createElement('div')
      row.className = 'instrument'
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
      const value = document.createElement('dd')
      value.textContent = absent
      row.append(svg, name, value)
      rows.append(row)
      activeRows.set(instrument.field, value)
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

  function render(reading) {
    const { observation, meta, siri } = reading ?? {}
    const status = meta?.status ?? 'unavailable'
    gauge.dataset.status = rows.dataset.status = status
    const instruments = status === 'unavailable' ? null : observation
    const percent = instruments?.ThermalBattery.percent
    const gallons = instruments?.ThermalBattery.equivalentGallons
    gauge.style.setProperty('--fill', `${percent ?? 0}%`)
    byId('charge').textContent = percent === null || percent === undefined ? '–' : `${Math.round(percent)}%`
    byId('gallons').textContent = Number.isFinite(gallons) ? `${Math.round(gallons)} gal equivalent` : 'Equivalent gallons unavailable'
    const source = { 'logger-db': 'Logger', native: 'Pod' }[meta?.source]
    const words = status === 'unavailable' ? 'Waiting for an observation'
      : `${status === 'stale' ? 'Stale · ' : ''}${source} · ${ageWords(meta.ageSeconds)}`
    byId('age').textContent = words
    byId('age').title = meta?.observedAt ?? ''
    const temperature = (item) => Number.isFinite(item?.fahrenheit) ? `${item.fahrenheit.toFixed(1)} °F` : absent
    const flow = instruments?.WaterFlow.gallonsPerMinute
    const call = instruments?.HeatCall
    const pump = instruments?.HeatPump
    const display = {
      TankTemp: temperature(instruments?.TankTemp), HotWaterTemp: temperature(instruments?.HotWaterTemp),
      WaterFlow: Number.isFinite(flow) ? `${flow.toFixed(2)} gpm` : absent,
      HeatCall: call?.active === true ? 'Heating requested' : call?.label ?? absent,
      HeatPump: pump?.running === true ? `Running · ${Math.round(pump.watts)} W` : pump?.running === false ? 'Idle' : absent,
    }
    for (const [key, value] of activeRows) value.textContent = display[key] ?? absent
    byId('sentence').textContent = siri?.sentence ?? 'Connect to see what Siri will say.'
  }

  async function settings() {
    byId('settings').hidden = byId('pairing').hidden = byId('siri').hidden = false
    const blocks = await ui.getPluginConfig()
    const saved = blocks[0] ?? { platform: 'HarvestPod', name: 'Harvest Pod' }
    for (const input of form.querySelectorAll('[name]')) {
      const value = saved[input.name]
      if (input.type === 'checkbox') input.checked = value === true
      else if (value !== undefined) input.value = value
    }
    form.elements.transport.value = saved.transport ?? (saved.dbPath ? 'logger-db' : 'native')
    let update = Promise.resolve()
    let previewing = false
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
      const perShower = form.elements.galPerShower
      perShower.setCustomValidity(perShower.valueAsNumber === 0 ? 'Enter an amount greater than zero.' : '')
      const data = values()
      byId('siri-url').textContent = `http://${data.listenerAddress || '127.0.0.1'}:${data.listenerPort ?? 8932}/tank.json`
    }
    const stage = () => {
      showFields()
      if (!form.checkValidity()) return
      const config = values()
      update = update.catch(() => {}).then(() => ui.updatePluginConfig([config, ...blocks.slice(1)]))
      update.catch(() => { byId('connection-result').textContent = 'Settings could not be updated.' })
    }
    showFields()
    form.addEventListener('change', stage)
    form.addEventListener('submit', (event) => event.preventDefault())
    byId('generate-key').addEventListener('click', async () => {
      try {
        form.elements.agentToken.value = await ui.request('/new-key')
        stage()
        form.elements.agentToken.focus()
        byId('connection-result').textContent = 'Access key generated. Save in Homebridge to apply it.'
      } catch {
        byId('connection-result').textContent = 'Could not generate an access key.'
      }
    })
    byId('test-connection').addEventListener('click', async (event) => {
      if (!form.reportValidity()) return
      const button = event.currentTarget
      button.disabled = previewing = true
      byId('connection-result').textContent = 'Reading the Pod…'
      try {
        const reading = await ui.request('/preview', values())
        render(reading)
        byId('connection-result').textContent = reading.failure?.message ??
          (reading.observation ? 'Observation received. Save in Homebridge to keep your settings.' : 'No observation yet.')
      } catch {
        byId('connection-result').textContent = 'Could not complete the connection check.'
      } finally {
        button.disabled = false
      }
    })
    const refresh = async () => {
      if (previewing || !saved.listenerEnabled) return
      try {
        const reading = await ui.request('/dashboard', saved)
        if (!previewing) render(reading)
      } catch {
        // Connection testing remains available if the running listener is down.
      }
    }
    void refresh()
    setInterval(refresh, 15_000)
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
