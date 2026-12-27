(() => {
  const byId = id => document.getElementById(id)
  const gauge = document.querySelector('.gauge')
  const text = (id, value) => {
    if (byId(id).textContent !== String(value)) byId(id).textContent = value
  }
  const storageKey = 'harv-glance-v1'
  const household = /^hp-tank\+[a-f0-9]{48}$/
  const interval = 300_000
  const staleAfter = 1_800_000
  const expiresAfter = 3600_000
  let key = null
  let reading = null
  let connected = false
  let lastAttempt = -Infinity
  let pending
  let generation = 0
  let installPrompt

  // Remember only the scoped credential and a minimal past tank observation.
  // Current estimates are never restored from storage.
  function save() {
    try {
      if (!key) localStorage.removeItem(storageKey)
      else {
        const past = reading && {
          source: reading.source, status: reading.status, observedAt: reading.observedAt,
          ageSeconds: reading.ageSeconds, receivedAt: reading.receivedAt,
          percent: reading.percent, gallons: reading.gallons,
          capacityGallons: reading.capacityGallons, notice: reading.notice,
        }
        localStorage.setItem(storageKey, JSON.stringify({ key, past }))
      }
    } catch {
      // Storage can be disabled in a browser. The current page still works.
    }
  }

  const whole = (number, max) => Number.isSafeInteger(number) && number >= 0 && number <= max

  function ageMs() {
    if (typeof reading?.observedAt !== 'string' || !whole(reading.ageSeconds, 8.64e12) ||
        !whole(reading.receivedAt, 8.64e15)) return null
    const observed = Date.parse(reading.observedAt)
    const now = Date.now()
    if (!(observed > 0) || observed > now + 15000 || new Date(observed).toISOString() !== reading.observedAt) return null
    return Math.max(now - observed, reading.ageSeconds * 1000 + Math.max(0, now - reading.receivedAt))
  }

  function ageWords(age) {
    if (age === null) return 'age unavailable'
    const minutes = Math.floor(age / 60_000)
    if (minutes < 1) return 'less than a minute ago'
    const hours = Math.floor(minutes / 60)
    if (hours < 1) return minutes + (minutes === 1 ? ' minute ago' : ' minutes ago')
    const days = Math.floor(hours / 24)
    if (days < 1) return hours + (hours === 1 ? ' hour ago' : ' hours ago')
    return days + (days === 1 ? ' day ago' : ' days ago')
  }

  const preference = 'harv.glance.temperature'
  const toggle = byId('temperature-unit')
  let celsius = false
  try { celsius = localStorage.getItem(preference) === 'C' } catch { /* Storage may be blocked. */ }
  toggle.addEventListener('click', () => {
    celsius = !celsius
    try { localStorage.setItem(preference, celsius ? 'C' : 'F') } catch { /* Page-only preference. */ }
    render()
  })

  function temperature(f) {
    if (!Number.isFinite(f) || f < -40 || f > 250) return '–'
    return celsius ? Number(((f - 32) * 5 / 9).toFixed(2)) + ' °C' : f + ' °F'
  }

  function render() {
    toggle.textContent = celsius ? 'Show °F' : 'Show °C'
    byId('login').hidden = Boolean(key)
    byId('glance').hidden = !key
    byId('sign-out').hidden = !key
    if (!key) return

    const age = ageMs()
    let status = reading?.status ?? 'unavailable'
    if (age === null) status = 'unavailable'
    else if (age >= expiresAfter) status = 'dead'
    else if (status === 'fresh' && (!connected || age > staleAfter)) status = 'stale'
    const fresh = status === 'fresh'
    const measured = fresh || status === 'stale'
    const percent = measured && Number.isFinite(reading?.percent) && reading.percent >= 0 && reading.percent <= 100
      ? reading.percent : null
    const gallons = measured && Number.isFinite(reading?.gallons) && reading.gallons >= 0 && reading.gallons <= 2000 &&
      (reading.capacityGallons === null || reading.gallons <= reading.capacityGallons) ? reading.gallons : null
    const source = { 'logger-db': 'Logger', native: 'Native Pod' }[reading?.source] ?? ''
    const badge = !connected ? (status === 'dead' ? 'Offline · expired' : status === 'stale' ? 'Offline · stale' : 'Offline · unavailable')
      : { fresh: 'Fresh', stale: 'Stale', dead: 'Expired', unavailable: 'Unavailable' }[status]
    text('status', reading ? badge : navigator.onLine ? 'Connecting' : 'Offline')
    byId('status').dataset.status = status
    const previous = status === 'stale' && percent !== null ? 'At last reading' : ''
    text('age', reading ? [source, ageWords(age), previous].filter(Boolean).join(' · ') : '')
    byId('instruments').dataset.status = status
    byId('instruments').dataset.charging = String(fresh && reading.charging === true)
    text('temperatures', measured
      ? `Tank top ${temperature(reading.tankF)} · Hot water ${temperature(reading.mixedF)}`
      : 'Temperatures unavailable')
    text('probes', measured && (reading.t1F != null || reading.t10F != null)
      ? `Pipe probes · T1 ${temperature(reading.t1F)} · T10 ${temperature(reading.t10F)}` : '')
    text('reading-notice', measured && typeof reading.notice === 'string' ? reading.notice : '')
    text('percent', percent === null ? '–' : Math.round(percent))
    text('gallons', gallons !== null ? Number(gallons.toFixed(1)) + ' equivalent gal' : 'Charge unavailable')
    document.querySelector('.unit').hidden = percent === null
    drawBattery(gauge, percent, status)
    document.querySelector('.arc').toggleAttribute('hidden', percent === null)
    byId('arc').setAttribute('stroke-dasharray', (percent ?? 0) + ' 100')

    text('baths', fresh && whole(reading.baths, 2000) ? reading.baths : '–')
    text('showers', fresh && whole(reading.showers, 2000) ? reading.showers : '–')
    text('capacity-note', fresh && reading.confidence === 'low'
      ? (age >= interval ? 'I may have missed some use.' : 'I’m assuming the reserve.')
      : '')
    const minutes = fresh && whole(reading.refillMinutes, 7 * 24 * 60) ? reading.refillMinutes : null
    text('refill', Number.isFinite(minutes) ? minutes === 0 ? 'Comfortably full' : 'About ' + minutes + ' min' : '–')
    text('refill-detail', Number.isFinite(minutes) && minutes > 0
      ? (reading.charging ? 'Charging now' : 'Once charging starts') : '')
    text('message', !reading ? 'I’m waiting for a tank reading.'
      : !connected ? 'I can’t reach the brain. My last reading may have changed.'
      : status === 'dead' ? 'My last reading has expired.'
      : status === 'stale' ? 'My last reading is stale. I need a fresh one for estimates.'
      : status === 'unavailable' ? 'I can’t see the tank right now.'
      : percent === null ? 'I don’t have a charge reading.' : '')
    text('observed', age === null ? 'Observation time unavailable'
      : 'Observed ' + new Date(reading.observedAt).toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC'))
  }

  function signOut(message = '', removeStored = true) {
    generation++
    pending?.abort()
    pending = null
    key = null
    reading = null
    connected = false
    lastAttempt = -Infinity
    if (removeStored) save()
    byId('key').value = ''
    text('login-notice', message)
    render()
  }

  async function refresh(candidate = key) {
    if (!candidate || pending) return
    const currentGeneration = generation
    const controller = new AbortController()
    pending = controller
    lastAttempt = Date.now()
    const timeout = setTimeout(() => controller.abort(), 10_000)
    byId('login-form').querySelector('button').disabled = true
    try {
      const response = await fetch('/pwa/glance.json', {
        headers: { Authorization: 'Bearer ' + candidate },
        cache: 'no-store', credentials: 'omit', redirect: 'error', signal: controller.signal,
      })
      if (generation !== currentGeneration) return
      if (response.status === 401 || response.status === 403) {
        signOut(response.status === 403 ? 'Check the saved address against the Harv link in Homebridge.'
          : 'That household key no longer opens Harv. Ask for a new one.')
        return
      }
      if (response.status === 429 && !key) {
        text('login-notice', 'Too many attempts. Try again in a minute.')
        return
      }
      if (!response.ok) throw new Error('Read unavailable')
      const next = await response.json()
      if (generation !== currentGeneration) return
      if (!['fresh', 'stale', 'dead', 'unavailable'].includes(next.status)) throw new Error('Invalid reading')
      key = candidate
      reading = { ...next, receivedAt: Date.now() }
      connected = true
      byId('key').value = ''
      text('login-notice', '')
      save()
    } catch {
      if (generation !== currentGeneration) return
      connected = false
      if (!key) text('login-notice', 'I can’t connect right now. Check your network and try again.')
    } finally {
      clearTimeout(timeout)
      if (pending === controller) pending = null
      byId('login-form').querySelector('button').disabled = false
      render()
    }
  }

  function tick() {
    render()
    if (key && navigator.onLine && !document.hidden && Date.now() - lastAttempt >= interval) refresh()
  }

  byId('login-form').addEventListener('submit', event => {
    event.preventDefault()
    const candidate = byId('key').value.trim()
    if (!household.test(candidate)) {
      text('login-notice', 'Enter a household key from Homebridge settings.')
      return
    }
    refresh(candidate)
  })
  byId('sign-out').addEventListener('click', () => signOut())
  window.addEventListener('offline', () => { connected = false; pending?.abort(); render() })
  window.addEventListener('online', () => {
    // Offline attempts may have consumed the interval before the network returned.
    if (!connected) lastAttempt = -Infinity
    tick()
  })
  document.addEventListener('visibilitychange', tick)
  window.addEventListener('storage', event => {
    // Signing out or switching credentials in another tab removes this view.
    if (event.key === storageKey || event.key === null) {
      try {
        const stored = event.newValue && JSON.parse(event.newValue)
        if (stored?.key !== key) signOut('', false)
      } catch {
        signOut('', false)
      }
    }
  })

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    installPrompt = event
  })
  byId('transport-note').hidden = window.isSecureContext
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone
  byId('install').hidden = Boolean(standalone)
  byId('install').addEventListener('click', async () => {
    if (installPrompt) {
      await installPrompt.prompt()
      installPrompt = null
    } else {
      byId('install-help').hidden = false
      text('install-help', window.isSecureContext
        ? 'In Safari, use Share → Add to Home Screen. In other browsers, look for Install app in the menu.'
        : 'Use a trusted HTTPS address for offline installation. This LAN HTTP page can show readings while connected.')
    }
  })
  window.addEventListener('appinstalled', () => { byId('install').hidden = true })
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('/pwa/sw.js').catch(() => {
      byId('install-help').hidden = false
      text('install-help', 'Offline installation is unavailable in this browser.')
    })
  }

  try {
    const stored = JSON.parse(localStorage.getItem(storageKey))
    if (household.test(stored?.key)) {
      key = stored.key
      // Older caches used pipe probes and uncapped gallons. Keep the key,
      // but wait for the updated brain before displaying a cached reading.
      reading = stored.past && Object.hasOwn(stored.past, 'capacityGallons') ? stored.past : null
    }
  } catch {
    // A blocked or invalid stored value starts with a clean sign-in.
  }
  tick()
  setInterval(tick, 1000)
})()
