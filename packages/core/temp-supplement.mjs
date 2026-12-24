import { supplementTankTemp } from './model.mjs'

// Wrap a logger transport so its latest() pairs in the tank-top
// temperature from a direct Pod transport when the logger feed lacks
// one. A direct-feed failure never costs the logger reading: the
// logger observation passes through with its gap intact.
export function withTemperatureSupplement(base, direct) {
  return {
    ...base,
    async latest() {
      const observation = await base.latest()
      if (!observation || Number.isFinite(observation.TankTemp?.fahrenheit)) return observation
      let directObs = null
      try { directObs = await direct.latest() } catch { return observation }
      return supplementTankTemp(observation, directObs)
    },
  }
}
