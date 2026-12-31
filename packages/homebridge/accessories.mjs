import { LOW_CHARGE_PERCENT, safeError } from '../core/index.mjs'
import { DELIVERY_TEMPERATURE_SOURCE, tankCharging } from '../core/model.mjs'
import { instruments } from '../core/presentation.mjs'

function celsius(instrument) {
  if (!Number.isFinite(instrument?.fahrenheit)) return null
  const value = (instrument.fahrenheit - 32) * 5 / 9
  return value >= -270 && value <= 100 ? Math.round(value * 10) / 10 : null
}

const numericState = (active) => typeof active === 'boolean' ? Number(active) : null

const spokenServiceNames = { TankTemp: 'Tank Temperature', HotWaterTemp: 'Hot Water Temperature' }

const sampleCharacteristics = {
  ThermalBattery: {
    BatteryLevel: (item) => Number.isFinite(item?.percent) ? Math.round(item.percent) : null,
    StatusLowBattery: (item) => Number.isFinite(item?.exactPercent) ? Number(item.exactPercent < LOW_CHARGE_PERCENT) : null,
    ChargingState: (_item, observation) => numericState(tankCharging(observation)),
  },
  TankTemp: { CurrentTemperature: celsius },
  HotWaterTemp: { CurrentTemperature: celsius },
  WaterFlow: { InUse: (item) => numericState(item?.active), Active: (item) => numericState(item?.active) },
  HeatCall: { ContactSensorState: (item) => numericState(item?.active) },
  HeatPump: { On: (item) => item?.running ?? null },
}

export function configureAccessories({ api, cache, state, plugin, platform, deliveryTemperatureSource, onEvent = () => {} }) {
  const { Characteristic, Service, HapStatusError, HAPStatus, uuid } = api.hap
  const offline = () => new HapStatusError(HAPStatus.SERVICE_COMMUNICATION_FAILURE)
  const created = []
  const restored = []
  const update = []

  for (const row of instruments) {
    const id = uuid.generate(`${plugin}:${row.key}`)
    const existing = cache.get(id)
    if (row.field === 'HotWaterTemp' && deliveryTemperatureSource !== DELIVERY_TEMPERATURE_SOURCE) {
      if (existing) {
        api.unregisterPlatformAccessories(plugin, platform, [existing])
        cache.delete(id)
      }
      continue
    }
    const accessory = existing ?? new api.platformAccessory(row.name, id)
    const type = Service[row.service]
    const name = spokenServiceNames[row.field] ?? row.name
    const service = accessory.getService(type) ?? accessory.addService(type, name)
    // Older caches can predate both primary selection and ConfiguredName.
    // Repair the existing service in place, including on the two-service tank.
    if (!service.isPrimaryService) service.setPrimaryService()
    const configured = service.testCharacteristic(Characteristic.ConfiguredName)
      ? service.getCharacteristic(Characteristic.ConfiguredName)
      : service.addCharacteristic(Characteristic.ConfiguredName)
    if (!configured.value?.trim()) {
      // Expand only the original abbreviated defaults. A controller may have
      // given the service its own Name even before ConfiguredName existed.
      const label = service.getCharacteristic(Characteristic.Name)
      const cached = label.value?.trim() ? label.value : service.displayName
      const seed = !cached?.trim() || cached === row.name ? name : cached
      if (label.value !== seed) label.updateValue(seed)
      configured.updateValue(seed)
    }
    configured.on('change', ({ oldValue, newValue }) => {
      if (oldValue !== newValue) api.updatePlatformAccessories([accessory])
    })

    const info = accessory.getService(Service.AccessoryInformation)
    info.setCharacteristic(Characteristic.Manufacturer, 'O’Leary Good, LLC')
      .setCharacteristic(Characteristic.Model, 'Harvest Pod')
    if (row.service === 'Valve') {
      service.setCharacteristic(Characteristic.ValveType, Characteristic.ValveType.GENERIC_VALVE)
      service.setCharacteristic(Characteristic.IsConfigured, Characteristic.IsConfigured.CONFIGURED)
    }

    // A failed HAP update should leave the other instruments and future polls running.
    const updateHomeKit = (apply) => {
      try {
        apply()
      } catch (error) {
        onEvent('error', 'homekit_update_failed', { accessory: row.name, ...safeError(error) })
      }
    }
    const bindMeasurements = (target, field) => Object.entries(sampleCharacteristics[field]).map(([key, measure]) => {
      // Recheck age on every HomeKit read. During backoff a sample can expire
      // well before the next push. A fault keeps an unreadable pump or
      // sensor distinct from measured idle or zero.
      const value = () => {
        const { meta, observation } = state.read()
        return meta.status === 'fresh' ? measure(observation[field], observation) : null
      }
      const characteristic = target.getCharacteristic(Characteristic[key])
      characteristic.onGet(() => {
        const measured = value()
        if (measured === null) throw offline()
        return measured
      })
      if (key === 'On' || key === 'Active') {
        characteristic.onSet(() => {
          if (value() === null) throw offline()
          // Valve and Switch expose writable controls even on a read-only bridge.
          // Let HAP finish the write before restoring the measurement, or the
          // requested value can overwrite it. No command goes to the Pod.
          setImmediate(() => updateHomeKit(() => characteristic.updateValue(value() ?? offline())))
        })
      }
      return { value, characteristic }
    })

    const readers = bindMeasurements(service, row.field)
    const updates = [...readers]
    // Battery signals a fault through failed reads of its measurements.
    if (row.service !== 'Battery') {
      // HAP does not list StatusFault as an optional Switch characteristic.
      if (row.service === 'Switch' && !service.testCharacteristic(Characteristic.StatusFault)) {
        service.addCharacteristic(Characteristic.StatusFault)
      }
      const fault = service.getCharacteristic(Characteristic.StatusFault)
      const faultValue = () => readers.some(({ value }) => value() === null)
        ? Characteristic.StatusFault.GENERAL_FAULT : Characteristic.StatusFault.NO_FAULT
      fault.onGet(faultValue)
      updates.push({ value: faultValue, characteristic: fault })
    }

    if (row.field === 'TankTemp') {
      // Expose charge alongside the tank probe without assuming how Home renders it.
      // Keep the original Battery and its IDs, and expose the same readings here.
      const battery = accessory.getService(Service.Battery) ?? accessory.addService(Service.Battery)
      // Distinguish stored heat from a probe's own battery in clients that
      // show service names. Leave the standalone Thermal Battery name unique.
      const label = battery.getCharacteristic(Characteristic.Name)
      if (!label.value?.trim()) label.updateValue(battery.displayName?.trim() || 'Stored Heat')
      updates.push(...bindMeasurements(battery, 'ThermalBattery'))
    }

    update.push(() => updateHomeKit(() => {
      const firmware = state.read().observation?.firmware
      if (firmware) info.updateCharacteristic(Characteristic.FirmwareRevision, firmware)
      for (const { value, characteristic } of updates) characteristic.updateValue(value() ?? offline())
    }))
    if (existing) restored.push(accessory)
    else created.push(accessory)
  }

  if (created.length) api.registerPlatformAccessories(plugin, platform, created)
  if (restored.length) api.updatePlatformAccessories(restored)
  return () => update.forEach((refresh) => refresh())
}
