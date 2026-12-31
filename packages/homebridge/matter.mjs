import { randomUUID } from 'node:crypto'
import { readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { instruments } from '../core/presentation.mjs'

const fields = {
  tankCharge: [2, 'percent', '%'],
  tankTemperature: [3, 'fahrenheit', '°F'],
  hotWaterFlowing: [5, 'gallonsPerMinute', 'gpm'],
  heatCallActive: [6, 'active', null],
  sanco2Running: [7, 'running', null],
}

// Slot 4 is reserved for a verified delivery probe. Logical slots never
// determine wire numbers. Homebridge persists those against accessory UUIDs.
export function matterRead(state) {
  const { meta, observation } = state.read()
  const current = meta.status === 'fresh' ? observation : null
  const endpoints = instruments.filter(row => fields[row.key]).map(({ key, name, field }) => {
    const [endpoint, property, unit] = fields[key]
    const value = current?.[field]?.[property] ?? null
    return { key, name, endpoint, unit, readOnly: true, value }
  })
  return {
    meta: { source: meta.source, status: meta.status, observedAt: meta.observedAt },
    endpoints,
    watts: current?.HeatPump?.watts ?? null,
  }
}

function flowRate(gpm) {
  if (!Number.isFinite(gpm)) return null
  // Matter reports tenths of a cubic metre per hour. A positive trickle
  // below the first representable step must never look like measured zero.
  const rate = Math.round(gpm * 3.785411784 * 0.6)
  return rate === 0 && gpm > 0 ? null : rate
}

export function matterPlan(matter, flowSensor, installation, view) {
  const types = matter.deviceTypes
  const mappings = {
    // Apple Home has no standalone Matter battery tile. Use its read-only
    // humidity sensor as a percentage display, in hundredths of a percent.
    tankCharge: [types.HumiditySensor, 'relativeHumidityMeasurement', 'measuredValue',
      percent => Number.isFinite(percent) && percent >= 0 && percent <= 100 ? Math.round(percent * 100) : null],
    tankTemperature: [types.TemperatureSensor, 'temperatureMeasurement', 'measuredValue',
      f => Number.isFinite(f) ? Math.round((f - 32) * 500 / 9) : null],
    hotWaterFlowing: [flowSensor, 'flowMeasurement', 'measuredValue', flowRate],
    // Matter true means a closed contact. HAP reports 1 for an open contact.
    heatCallActive: [types.ContactSensor, 'booleanState', 'stateValue',
      active => typeof active === 'boolean' ? !active : null],
    sanco2Running: [types.ElectricalSensor, 'electricalPowerMeasurement', 'activePower',
      () => Number.isFinite(view.watts) ? Math.round(view.watts * 1000) : null],
  }
  return view.endpoints.filter(row => mappings[row.key]).map(({ key, name, value }) => {
    const [deviceType, cluster, attribute, convert] = mappings[key]
    const measured = convert(value)
    const UUID = matter.uuid.generate('harv.matter:' + installation + ':' + key)
    return { key, UUID, name, deviceType, cluster, attribute, measured }
  })
}

async function installationId(storage) {
  const path = join(storage, 'harv-matter-installation')
  try {
    await writeFile(path, randomUUID(), { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
  const id = await readFile(path, 'utf8')
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('invalid_matter_installation')
  return id
}

export async function startMatter({ api, plugin, platform, state, onEvent, recordReadback }) {
  const matter = api.matter
  if (!matter || api.isMatterExternalsOnly?.()) throw new Error('matter_bridge_required')
  // Homebridge's facade has no FlowSensor alias. Resolve the device definition
  // from the host's matter.js tree, after Homebridge has initialized it.
  const { FlowSensorDevice } = await import('@matter/main/devices/flow-sensor')
  const storage = api.user.storagePath()
  const installation = await installationId(storage)
  const plan = view => matterPlan(matter, FlowSensorDevice, installation, view)
  const accessories = plan(matterRead(state)).map(({ key, UUID, name, deviceType, cluster, attribute, measured }) => ({
    UUID, displayName: name, deviceType,
    manufacturer: 'O’Leary Good, LLC', model: 'Harvest Pod',
    serialNumber: UUID.replaceAll('-', ''),
    // BooleanState has no null. Its initial placeholder stays unreachable
    // until a measured contact state has been published.
    clusters: { [cluster]: {
      ...(key === 'tankCharge' && { minMeasuredValue: 0, maxMeasuredValue: 10000 }),
      [attribute]: cluster === 'booleanState' ? measured ?? false : measured,
    } },
  }))
  await matter.registerPlatformAccessories(plugin, platform, accessories)
  let pending
  let publishing = false
  let stopped = false
  api.on('shutdown', () => { stopped = true })

  async function publish() {
    publishing = true
    while (pending && !stopped) {
      const view = pending
      pending = undefined
      const rows = plan(view)
      const results = await Promise.allSettled(rows.map(async ({ UUID, cluster, attribute, measured }) => {
        const reachable = measured !== null
        if (!reachable) await matter.updateAccessoryState(UUID, 'bridgedDeviceBasicInformation', { reachable })
        if (reachable || cluster !== 'booleanState') {
          await matter.updateAccessoryState(UUID, cluster, { [attribute]: measured })
        }
        if (reachable) await matter.updateAccessoryState(UUID, 'bridgedDeviceBasicInformation', { reachable })
        const info = await matter.getAccessoryState(UUID, 'bridgedDeviceBasicInformation')
        const actual = await matter.getAccessoryState(UUID, cluster)
        if (info?.reachable !== reachable || (reachable || cluster !== 'booleanState') && actual?.[attribute] !== measured) {
          throw new Error('matter_readback_failed')
        }
        return reachable ? actual[attribute] : null
      }))
      // Keep the four collector channels independent of the Home display.
      const readings = rows.map(({ key, name }, index) => ({ key, name, result: results[index] }))
      const charge = readings.find(row => row.key === 'tankCharge').result
      if (charge.status === 'rejected') onEvent('error', 'matter_update_failed', { endpoint: 'tankCharge', failed: 1 })
      const channels = readings.filter(row => row.key !== 'tankCharge')
      const failed = channels.filter(({ result }) => result.status === 'rejected').length
      if (failed) onEvent('error', 'matter_update_failed', { failed })
      else {
        if (recordReadback) {
          const path = join(storage, 'harv-matter-readback.json')
          const values = Object.fromEntries(channels.map(({ name, result }) => [name, result.value]))
          try {
            await writeFile(path + '.tmp', JSON.stringify({ ...view.meta, values }), { mode: 0o600 })
            await rename(path + '.tmp', path)
          } catch {
            onEvent('error', 'matter_readback_storage_failed')
          }
        }
        onEvent('info', 'matter_readback', { ...view.meta, count: channels.length,
          tankChargePct: charge.value == null ? null : charge.value / 100 })
      }
    }
    publishing = false
  }
  return () => {
    pending = matterRead(state)
    if (!publishing) void publish()
  }
}
