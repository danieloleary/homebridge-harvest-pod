// Synthetic adapter contract. Only the disposable harness enrolls consumers.
// There is no listener, discovery, Matter SDK, pairing or production startup hook.
import { instruments } from '../core/presentation.mjs'

// Candidate endpoint slots 0 and 1 are reserved for the root and aggregator.
// Homebridge assigns wire endpoint numbers from its own persisted cache.
// Never allocate these logical slots by array index or reuse retired slots.
const assignments = {
  tankCharge: [2, 'percent', '%'],
  tankTemperature: [3, 'fahrenheit', '°F'],
  hotWaterTemperature: [4, 'fahrenheit', '°F'],
  hotWaterFlowing: [5, 'active', null],
  heatCallActive: [6, 'active', null],
  sanco2Running: [7, 'running', null],
}

const installationPattern = /^harv-synthetic(?:-[a-z0-9]+)?$/
const audiences = new Set(['matter', 'ha-native'])
const deny = () => { throw new Error('synthetic_access_denied') }

function frame(installationId, state) {
  const { meta, observation } = state.read()
  const present = meta.status === 'fresh' && observation
  const selected = present ? Object.fromEntries(instruments.map(({ key, field }) => {
    const [, property] = assignments[key]
    return [field, { [property]: observation[field]?.[property] ?? null }]
  })) : null
  if (selected) selected.HeatPump.watts = observation.HeatPump?.watts ?? null

  return {
    schemaVersion: 1,
    synthetic: true,
    installationId,
    meta: { source: meta.source, status: meta.status, observedAt: meta.observedAt },
    observation: selected && { ...selected, source: observation.source, time: observation.time },
  }
}

function matterView(cache) {
  const { observation, ...header } = cache
  return {
    ...header,
    // This is a protocol-neutral read model. An SDK adapter must still choose
    // conforming Matter device types, cluster units and unavailable semantics.
    endpoints: instruments.map(({ key, field, name }) => {
      const [endpoint, property, unit] = assignments[key]
      return {
        key, endpoint, name, unit,
        readOnly: true,
        value: observation?.[field]?.[property] ?? null,
      }
    }),
  }
}

export function createMatter2Sandbox() {
  const installations = new Map()
  const states = new Set()
  const grants = new Map()

  return {
    // A trusted bootstrap binds one persistent installation ID to one state.
    register(installationId, state) {
      if (typeof installationId !== 'string' || !installationPattern.test(installationId) ||
          installations.has(installationId) || states.has(state) || typeof state?.read !== 'function') deny()
      installations.set(installationId, state)
      states.add(state)
    },
    // Opaque, process-local fixture capabilities stand in for authenticated
    // subjects. An SDK or HA transport must authenticate before this boundary.
    enroll(installationId, audience) {
      if (!installations.has(installationId) || !audiences.has(audience)) deny()
      const capability = Object.freeze({})
      grants.set(capability, { installationId, audience })
      return capability
    },
    revoke(capability) {
      grants.delete(capability)
    },
    request(capability, request) {
      const { installationId, audience, operation } = request ?? {}
      const grant = grants.get(capability)
      if (!grant || operation !== 'read' || grant.installationId !== installationId ||
          grant.audience !== audience) deny()
      // Authorization precedes even reading state, and each result is a fresh
      // minimal projection. No command, history, configuration or key surface.
      const cache = frame(installationId, installations.get(installationId))
      return audience === 'matter' ? matterView(cache) : cache
    },
  }
}

// Prepare only the sensor types that have a read-only, nullable Matter
// measurement today. The caller is a trusted fixture, never a transport
// request. Homebridge owns registration, endpoint numbering and fabric state.
export function temperatureAccessoryPlan(matter, view) {
  if (!matter || view?.synthetic !== true || !installationPattern.test(view.installationId)) deny()
  return view.endpoints.filter(({ key }) => key === 'tankTemperature' || key === 'hotWaterTemperature')
    .map(({ key, name, value }) => {
      const UUID = matter.uuid.generate('harv.matter:' + view.installationId + ':' + key)
      return {
        UUID,
        displayName: name,
        deviceType: matter.deviceTypes.TemperatureSensor,
        manufacturer: 'O’Leary Good, LLC',
        model: 'Harv synthetic',
        serialNumber: UUID.replaceAll('-', ''),
        context: { synthetic: true },
        clusters: {
          temperatureMeasurement: {
            measuredValue: Number.isFinite(value) ? Math.round((value - 32) * 500 / 9) : null,
          },
        },
      }
    })
}
