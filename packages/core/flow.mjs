export const MINUTE_MS = 60_000
export const LOGGER_SAMPLE_MINUTES = 5
export const MAX_SAMPLE_GAP_MS = LOGGER_SAMPLE_MINUTES * 1.5 * MINUTE_MS
export const GALLONS_PER_SHARED_BATH = 30

// HomeKit reports any positive flow. For activity estimates, ignore trickles
// below 0.3 gpm and require three minutes before suggesting a shower or bath.
const FLOW_THRESHOLD_GPM = 0.3
const SHOWER_MINUTES = 3
const pacificHour = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', hour: 'numeric', hourCycle: 'h23',
})

export const isDraw = (gpm) => Number.isFinite(gpm) && gpm >= FLOW_THRESHOLD_GPM

export function sampleDraw(time, gpm) {
  return Number.isFinite(time) && isDraw(gpm)
    ? { start: time, through: time, gpm, sampleCount: 1, gallons: 0 } : null
}

export function joinDraws(earlier, later) {
  if (!earlier) return null
  const minutes = (later.start - earlier.through) / MINUTE_MS
  // Hold the earlier rate only until another flowing sample confirms the run.
  // At 7½ minutes (1½ logger periods) a missing sample could hide a stop.
  if (minutes <= 0 || later.start - earlier.through >= MAX_SAMPLE_GAP_MS) return null
  return { ...later, start: earlier.start, sampleCount: earlier.sampleCount + later.sampleCount,
    gallons: earlier.gallons + minutes * earlier.gpm + later.gallons }
}

export function classifyDraw(draw) {
  if (!draw || draw.through - draw.start < SHOWER_MINUTES * MINUTE_MS) return null
  // Use the Pacific start hour so crossing 4 pm during a long shower cannot
  // by itself turn it into a likely bath. Volume alone cannot identify a fixture.
  return draw.gallons >= GALLONS_PER_SHARED_BATH && Number(pacificHour.format(draw.start)) >= 16
    ? 'likely_bath' : 'likely_shower'
}
