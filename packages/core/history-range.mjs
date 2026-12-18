import { PodError } from './model.mjs'

export const MAX_HISTORY_DAYS = 31

// Date.parse normalizes impossible days and 24:00 to the next day.
export function calendarDate(value) {
  const time = Date.parse(value + 'T00:00:00Z')
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
}

export function timeRange(from, to) {
  const isoTime = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/
  const start = typeof from === 'string' && isoTime.test(from) ? Date.parse(from) : NaN
  const end = typeof to === 'string' && isoTime.test(to) ? Date.parse(to) : NaN
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start ||
      !calendarDate(from.slice(0, 10)) || !calendarDate(to.slice(0, 10))) {
    throw new PodError('invalid_range', 'Use ISO timestamps with offsets and put the end after the start.')
  }
  if (end - start > MAX_HISTORY_DAYS * 86_400_000) {
    throw new PodError('history_limit', 'Request up to 31 days at a time.')
  }
  return { start, end }
}
