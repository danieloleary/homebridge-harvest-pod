import { spokenTemperature, duration, flowRate } from '../core/speech.mjs'
import { agedReading, podAuth, readingAge } from '../core/model.mjs'

export function waterSentence(meta, observation, unit) {
  const age = agedReading(meta, 'hot water reading')
  if (age) return age
  const temperature = observation?.HotWaterTemp.fahrenheit
  const flow = observation?.WaterFlow.gallonsPerMinute
  if (temperature == null && flow == null) return "I can't read the hot water temperature or flow right now."
  if (temperature == null) return `I'm seeing a flow of ${flowRate(flow)}. I don't have a hot water temperature reading.`
  if (flow == null) return `I'm seeing hot water at ${spokenTemperature(temperature, unit)}. I don't have a flow reading.`
  return `I'm seeing hot water at ${spokenTemperature(temperature, unit)} and a flow of ${flowRate(flow)}.`
}

export function houseSentence(meta, call, delivering) {
  const age = agedReading(meta, 'thermostat reading')
  if (age) return age
  if (!call) return "I can't see what the thermostat's asking for right now."
  const demand = call === 'off' ? "I see the thermostat isn't calling for anything"
    : `I see the thermostat's asking for ${call === 'fan' ? 'the fan' : call.replace('cool', 'cooling')}`
  if (delivering == null) return `${demand}, but I can't tell if I'm sending heat to the house.`
  return `${demand}, and I'm ${delivering ? '' : 'not '}sending heat to the house.`
}

export function recoverySentence({ rooms }, unit) {
  if (rooms.length === 1) {
    const [room] = rooms
    return `That morning, I saw ${spokenTemperature(room.actualF, unit)} in the room with the thermostat set to ${spokenTemperature(room.targetF, unit)}.`
  }
  const met = rooms.filter((room) => room.metTarget).length
  return `That morning, I saw ${met} of ${rooms.length} rooms at or above their target temperatures.`
}

export function costSentence({ cost, currency, coveredSeconds, requestedSeconds }) {
  const cents = Math.round(cost * 100)
  const amount = currency === 'USD' && cost < 1 ? `${cents} ${cents === 1 ? 'cent' : 'cents'}` : new Intl.NumberFormat('en-US', {
    style: 'currency', currency, currencyDisplay: 'name', minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(cost)
  const total = `I've added up ${amount} in heating costs`
  if (coveredSeconds === requestedSeconds) return total + ' for the full period.'
  return `${total}. My readings cover only part of that time, about ${duration(coveredSeconds)} out of ${duration(requestedSeconds)}.`
}

export function flowSentence(events, samples, coveredSeconds, requestedSeconds) {
  const result = observedFlowSentence(events, samples)
  if (!samples || coveredSeconds === requestedSeconds) return result
  const coverage = coveredSeconds
    ? `My interval readings cover only part of that time, about ${duration(coveredSeconds)} out of ${duration(requestedSeconds)}.`
    : "I don't have any bounded intervals to estimate how much water was used."
  return `${result} ${coverage}`
}

function observedFlowSentence(events, samples) {
  if (!samples) return "I don't have any flow readings for that stretch."
  if (!events.length) return "I didn't see hot water flowing in those readings."
  const partial = events.filter((event) => event.partial).length
  const count = `hot water flowing ${events.length === 1 ? 'once' : `${events.length} times`}`
  if (partial === 1) return `I saw ${count}, but I missed part of ${events.length === 1 ? 'it' : 'one'}.`
  if (partial) return `I saw ${count}, but my readings are incomplete for ${partial} of them.`
  return `In those readings, I spotted ${count}.`
}

export function healthSentence(meta, reachable, failure) {
  if (Object.hasOwn(podAuth, failure?.code)) return failure.message
  if (failure?.code === 'poll_callback_failed') return "I can't confirm the latest reading because the update failed."
  const source = meta.source === 'native' ? 'the Pod' : 'the logger'
  if (reachable == null) return `I haven't checked ${source} yet.`
  if (!reachable) return `I can't see current readings from ${source}.`
  const connection = `I can reach ${source}`
  if (meta.status === 'stale') {
    return `${connection}, but my last reading is stale at ${readingAge(meta.ageSeconds)} old.`
  }
  if (meta.status === 'dead') return `${connection}. ${agedReading(meta, 'reading')}`
  if (meta.status === 'unavailable') return `${connection}, but I can't see any current readings.`
  return `${connection}, and my latest reading is fresh.`
}
