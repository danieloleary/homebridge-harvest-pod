import { podState } from '../../packages/core/index.mjs'
import { normalizeObservation } from '../../packages/core/model.mjs'
import { askTools, checkInput, toolDefinitions, toolError } from '../../packages/mcp/tools.mjs'
import manifest from './manifest.json' with { type: 'json' }
import { createHelper } from './helper.mjs'

export const demoTime = Date.UTC(2026, 0, 5, 2)
const minute = 60_000
const fixtureReadings = {
  'Demo A': { charge: 32, gallons: 48, draw: 0, watts: 0 },
  'Demo B': { charge: 74, gallons: 111, draw: 1.2, watts: 850 },
}

const reply = (status, value = {}) => ({
  status, contentType: 'application/json', body: JSON.stringify(value),
})

// In-memory, deterministic fixtures. No server, credentials, files, Pod
// transport, external URLs, or real owner data enter this rehearsal.
export async function createDemo({ onEvent = () => {} } = {}) {
  let clock = demoTime
  const now = () => clock
  const homes = new Map()
  const emit = (level, event, fields = {}) => onEvent({
    mode: 'synthetic', at: new Date(now()).toISOString(), level, event, ...fields,
  })
  emit('info', 'startup')
  for (const [alias, fixture] of Object.entries(fixtureReadings)) {
    const sample = time => normalizeObservation('synthetic', {
      ...fixture, time, capacity: 150, capacitySource: 'default',
      tankTemp: 142, hotWaterTemp: 118, reserve: 30, call: 'off', circulation: 0,
    })
    const rows = [15, 10, 5, 0].map(minutes => sample(demoTime - minutes * minute))
    const state = podState({
      source: 'synthetic',
      latest: async () => rows.at(-1),
      history: async (from, to) => rows.filter(row => row.time >= Date.parse(from) && row.time < Date.parse(to)),
      settings: async () => ({ ratePlan: 'Example TOU', intervals: null, reserve: null }),
    }, { now, onEvent: emit })
    await state.refresh()
    homes.set(alias, { ask: askTools(state, { now }), state, rows, sample, online: true, inFlight: false })
  }

  return {
    // Only the fixture operator can call install or choose an alias.
    // The bound capability simulates a vault resolving the same slot
    // name separately for each instance. A tool argument never routes it.
    install(alias, approvedTools = manifest.tools) {
      const home = homes.get(alias)
      if (!home || !Array.isArray(approvedTools) ||
          approvedTools.some(name => !manifest.tools.includes(name))) throw Error('Invalid synthetic installation.')
      const scope = new Set(approvedTools)
      const expiresAt = now() + 24 * 60 * minute
      let active = true
      const authorized = () => active && now() < expiresAt
      const request = async descriptor => {
        if (descriptor.url !== manifest.endpoint || descriptor.method !== 'POST' ||
            descriptor.vaultSurrogate !== manifest.authentication.surrogate ||
            descriptor.followRedirects !== false || descriptor.signal.aborted) return reply(403)
        if (!authorized()) {
          emit('warn', 'auth_denied', { reason: 'grant_inactive' })
          return reply(401)
        }
        if (!home.online) return reply(502)
        if (home.inFlight) return reply(429)
        if (Buffer.byteLength(descriptor.body) > manifest.limits.maxRequestBytes) return reply(413)
        const call = JSON.parse(descriptor.body)
        const tool = toolDefinitions.find(({ name }) => name === call.name)
        if (Object.keys(call).length !== 2 || !Object.hasOwn(call, 'arguments') ||
            !tool || !scope.has(call.name)) {
          emit('warn', 'auth_denied', { reason: 'scope_denied' })
          return reply(403)
        }
        emit('info', 'auth_allowed')
        home.inFlight = true
        try {
          let result
          try {
            checkInput(tool, call.arguments)
            result = await home.ask(call.name, call.arguments)
          } catch (error) {
            result = toolError(error, call.name)
          }
          if (!authorized() || !home.online || descriptor.signal.aborted) return reply(401)
          const response = reply(200, { mode: 'synthetic', result })
          return Buffer.byteLength(response.body) <= manifest.limits.maxResponseBytes ? response : reply(413)
        } finally {
          home.inFlight = false
        }
      }
      return {
        helper: createHelper({ request, approvedTools: [...scope] }),
        revoke() {
          active = false
          emit('info', 'grant_revoked')
        },
      }
    },
    advance(minutes) {
      if (!Number.isSafeInteger(minutes) || minutes < 0) throw Error('Use nonnegative whole minutes.')
      clock += minutes * minute
      for (const home of homes.values()) home.state.checkFreshness()
    },
    setOnline(alias, online) {
      homes.get(alias).online = online
    },
    async recover(alias) {
      const home = homes.get(alias)
      home.rows.push(home.sample(now()))
      await home.state.refresh()
    },
  }
}

if (import.meta.main) {
  const demo = await createDemo({ onEvent: event => console.error(JSON.stringify(event)) })
  const first = demo.install('Demo A')
  const second = demo.install('Demo B')
  const show = async (alias, installation) => {
    const { mode, result } = await installation.helper.callTool('tank_state')
    console.log(JSON.stringify({ label: 'Synthetic demo', alias, mode, charge: result.percent ?? null,
      source: result.source, observedAt: result.observedAt, ageSeconds: result.ageSeconds,
      status: result.status, sentence: result.sentence }))
  }
  await show('Demo A', first)
  await show('Demo B', second)
  demo.advance(16)
  await show('Demo A', first)
  await demo.recover('Demo A')
  await show('Demo A', first)
  first.revoke()
  try {
    await show('Demo A', first)
  } catch (error) {
    console.log(JSON.stringify({ label: 'Synthetic demo', alias: 'Demo A', outcome: error.code }))
  }
  await show('Demo B', second)
}
