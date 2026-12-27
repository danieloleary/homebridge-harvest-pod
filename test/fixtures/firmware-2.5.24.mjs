import open from '../../packages/fake-pod/fixtures/open-snapshot.json' with { type: 'json' }
import sparse from '../../packages/fake-pod/fixtures/sparse-snapshot.json' with { type: 'json' }
import properties from '../../packages/fake-pod/fixtures/open-properties.json' with { type: 'json' }

// Synthetic examples of the two authenticated envelopes in docs/API-CENSUS.md.
// The December 26 check established access, not a full firmware-specific schema.
export const replays = [
  {
    name: 'separate tank and pipe probes during a draw',
    installerData: {
      data: {
        ...open.data,
        snapshot: { ...open.data.snapshot, T4: 145, T1: 140, T2: 60, T10: 120, DF1: 1.5, DF2: 0 },
      },
    },
    properties,
    expected: {
      TankTemp: { fahrenheit: 145 }, HotWaterTemp: { fahrenheit: null },
      thermalEvidence: { socGallons: 48.6, T1: 140, T10: 120 },
      ThermalBattery: { equivalentGallons: 48.6, capacityEquivalentGallons: 218.9, percent: 22.2 },
      WaterFlow: { gallonsPerMinute: 2, active: true },
      HeatCall: { label: 'heat', active: true }, HeatPump: { watts: 879, running: true },
    },
  },
  {
    name: 'a sparse idle snapshot with measured zeroes',
    installerData: sparse,
    properties,
    expected: {
      TankTemp: { fahrenheit: null }, HotWaterTemp: { fahrenheit: null },
      ThermalBattery: { equivalentGallons: 0, capacityEquivalentGallons: 218.9, percent: 0 },
      WaterFlow: { gallonsPerMinute: 0, active: false },
      HeatCall: { label: null, active: null }, HeatPump: { watts: 1, running: false },
    },
  },
  {
    name: 'two configured tanks with a different charge multiplier',
    installerData: {
      data: {
        snapshot: { TS: 1767225720000, SOC: 75, T4: 136, P1: 0, CALL: 0, DF1: 0 },
        thermostat_call_mapping: { 0: 'OFF', 1: 'HEAT' },
      },
    },
    properties: {
      data: {
        system_type: 'OPEN',
        tank: { primary: { volume: 80 }, secondary: { volume: 20 }, soc_multiplier: 1.5 },
      },
    },
    expected: {
      TankTemp: { fahrenheit: 136 }, HotWaterTemp: { fahrenheit: null },
      ThermalBattery: { equivalentGallons: 75, capacityEquivalentGallons: 150, percent: 50 },
      WaterFlow: { gallonsPerMinute: 0, active: false },
      HeatCall: { label: 'off', active: false }, HeatPump: { watts: 0, running: false },
    },
  },
]
