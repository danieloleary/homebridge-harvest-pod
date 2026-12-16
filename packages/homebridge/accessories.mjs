import { LOW_CHARGE_PERCENT, safeError } from '../core/index.mjs'
import { instruments } from '../core/presentation.mjs'

function celsius(instrument) {
  if (!Number.isFinite(instrument?.fahrenheit)) return null
  const value = (instrument.fahrenheit - 32) * 5 / 9
  return value >= -270 && value <= 100 ? Math.round(value * 10) / 10 : null
}

const numericState = (active) => typeof active === 'boolean' ? Number(active) : null

const sampleCharacteristics = {
  ThermalBattery: {
    BatteryLevel: (item) => Number.isFinite(item?.percent) ? Math.round(item.percent) : null,
    StatusLowBattery: (item) => Number.isFinite(item?.percent) ? Number(item.percent < LOW_CHARGE_PERCENT) : null,
    ChargingState: (_item, observation) => numericState(observation?.HeatPump.running),
  },
  TankTemp: { CurrentTemperature: celsius },
  HotWaterTemp: { CurrentTemperature: celsius },
  WaterFlow: { InUse: (item) => numericState(item?.active), Active: (item) => numericState(item?.active) },
  HeatCall: { ContactSensorState: (item) => numericState(item?.active) },
  HeatPump: { On: (item) => item?.running ?? null },
}

export function configureAccessories({ api, cache, state, plugin, platform, onEvent = () => {} }) {
  const { Characteristic, Service, HapStatusError, HAPStatus, uuid } = api.hap
  const offline = () => new HapStatusError(HAPStatus.SERVICE_COMMUNICATION_FAILURE)
  const created = []
  const restored = []
  const update = []

  for (const row of instruments) {
    const id = uuid.generate(`${plugin}:${row.key}`)
    const existing = cache.get(id)
    const accessory = existing ?? new api.platformAccessory(row.name, id)
    accessory.displayName = row.name
    const type = Service[row.service]
    const service = accessory.getService(type) ?? accessory.addService(type, row.name)
    service.displayName = row.name
    service.setCharacteristic(Characteristic.Name, row.name)
    service.setPrimaryService()

    for (const legacy of [Service.MotionSensor, ...(row.field === 'HeatPump' ? [Service.ContactSensor] : [])]) {
      const obsolete = accessory.getService(legacy)
      if (obsolete) accessory.removeService(obsolete)
    }

    const info = accessory.getService(Service.AccessoryInformation)
    info.setCharacteristic(Characteristic.Name, row.name)
      .setCharacteristic(Characteristic.Manufacturer, 'O’Leary Good, LLC')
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
    const characteristics = sampleCharacteristics[row.field]
    const readers = Object.entries(characteristics).map(([name, measure]) => {
      const value = () => {
        const { meta, observation } = state.read()
        return meta.status === 'fresh' ? measure(observation[row.field], observation) : null
      }
      const characteristic = service.getCharacteristic(Characteristic[name])
      characteristic.onGet(() => {
        const measured = value()
        if (measured === null) throw offline()
        return measured
      })
      if (name === 'On' || name === 'Active') {
        characteristic.onSet(() => {
          if (value() === null) throw offline()
          // Send the measured value after HomeKit has processed the owner's write.
          setImmediate(() => updateHomeKit(() => characteristic.updateValue(value() ?? offline())))
        })
      }
      return { value, characteristic }
    })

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
