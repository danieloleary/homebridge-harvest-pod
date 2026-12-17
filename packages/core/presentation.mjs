import tokens from '../../design-tokens.json' with { type: 'json' }

export const designTokens = tokens

// HomeKit derives persistent UUIDs from key, while field selects telemetry.
// Keep keys stable across renames and preserve row order for MCP tool titles.
export const instruments = [
  { key: 'tankCharge', field: 'ThermalBattery', name: 'Thermal Battery', service: 'Battery', appleIcon: 'Battery', icon: 'vessel' },
  { key: 'tankTemperature', field: 'TankTemp', name: 'Tank Temp', service: 'TemperatureSensor', appleIcon: 'Temperature', icon: 'tank-thermometer' },
  { key: 'hotWaterTemperature', field: 'HotWaterTemp', name: 'Hot Water Temp', service: 'TemperatureSensor', appleIcon: 'Temperature', icon: 'water-thermometer' },
  { key: 'hotWaterFlowing', field: 'WaterFlow', name: 'Water Flow', service: 'Valve', appleIcon: 'Valve', icon: 'water-flow' },
  { key: 'heatCallActive', field: 'HeatCall', name: 'Heat Call', service: 'ContactSensor', appleIcon: 'Contact', icon: 'heat-call' },
  { key: 'sanco2Running', field: 'HeatPump', name: 'Heat Pump', service: 'Switch', appleIcon: 'Switch', icon: 'heat-pump' },
]
