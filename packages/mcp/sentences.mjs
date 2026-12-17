import { readingAge } from '../core/model.mjs'

function staleReading(meta, subject = 'reading') {
  return `My last ${subject} is ${readingAge(meta.ageSeconds)} old, so it's stale.`
}

export function waterSentence(meta, observation) {
  if (meta.status === 'stale') return staleReading(meta, 'hot water reading')
  const temperature = observation?.HotWaterTemp.fahrenheit
  const flow = observation?.WaterFlow.gallonsPerMinute
  const readings = []
  if (Number.isFinite(temperature)) readings.push(`hot water at ${temperature} degrees Fahrenheit`)
  if (Number.isFinite(flow)) readings.push(`a flow of ${flow} gpm`)
  return readings.length ? `I'm seeing ${readings.join(' and ')}.` : "I can't read the hot water temperature or flow right now."
}

export function pumpSentence(meta, pump, runtime) {
  if (meta.status === 'stale') return staleReading(meta, 'heat pump reading')
  if (pump?.running == null) {
    if (!runtime) return "I can't tell if the heat pump is running right now."
    return `I can't tell if the heat pump is running now, but it ran for ${runtime.runtimeSeconds} of the ${runtime.coveredSeconds} seconds I observed.`
  }
  const power = `${pump.watts} ${pump.watts === 1 ? 'watt' : 'watts'}`
  return pump.running ? `Yes, the heat pump's running and drawing ${power}.`
    : `No, the heat pump isn't running, and I'm seeing ${power}.`
}

export function houseSentence(meta, call, delivering) {
  if (meta.status === 'stale') return staleReading(meta, 'thermostat reading')
  if (!call) return "I can't see what the thermostat's asking for right now."
  const demand = call === 'off' ? "The thermostat isn't calling for anything"
    : `The thermostat's asking for ${call === 'fan' ? 'the fan' : call.replace('cool', 'cooling')}`
  if (delivering == null) return `${demand}, but I can't tell if I'm sending heat to the house.`
  return `${demand}, and I'm ${delivering ? '' : 'not '}sending heat to the house.`
}

export function recoverySentence({ rooms }) {
  if (rooms.length === 1) {
    const [room] = rooms
    return `That morning, I saw ${room.actualF} degrees Fahrenheit in the room with the thermostat set to ${room.targetF} degrees Fahrenheit.`
  }
  const met = rooms.filter((room) => room.metTarget).length
  return `I saw ${met} of ${rooms.length} rooms at or above their target temperatures that morning.`
}

export function costSentence({ cost, currency, coveredSeconds, requestedSeconds }) {
  if (coveredSeconds === requestedSeconds) return `I counted ${cost} ${currency} in heating costs for the full period.`
  const minutes = coveredSeconds % 60 === 0 && requestedSeconds % 60 === 0
  const coverage = minutes ? `${coveredSeconds / 60} of ${requestedSeconds / 60} minutes`
    : `${coveredSeconds} of ${requestedSeconds} seconds`
  return `I counted ${cost} ${currency} in heating costs, but my readings cover only ${coverage}.`
}

export function flowSentence(events, samples) {
  if (!samples) return "I don't have any flow readings for that stretch."
  if (!events.length) return "I didn't see any hot water draws in those readings."
  const partial = events.filter((event) => event.partial).length
  const count = `${events.length} hot water ${events.length === 1 ? 'draw' : 'draws'}`
  if (partial === 1) return `I saw ${count}, but I missed part of ${events.length === 1 ? 'it' : 'one'}.`
  if (partial) return `I saw ${count}, but my readings are incomplete for ${partial} of them.`
  return `I saw ${count} in those readings.`
}

export function healthSentence(meta, reachable) {
  const source = meta.source === 'native' ? 'the Pod' : 'the logger'
  if (reachable == null) return `I haven't checked ${source} yet.`
  if (!reachable) return `I can't see current telemetry from ${source}.`
  const connection = `I can reach ${source}`
  if (meta.status === 'stale') {
    return `${connection}, but my last reading is stale at ${readingAge(meta.ageSeconds)} old.`
  }
  if (meta.status === 'unavailable') return `${connection}, but I can't see any current readings.`
  return `${connection}, and my latest reading is fresh.`
}
