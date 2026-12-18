export const temperatures = [
  { name: 'below both thresholds', tank: 139.99, mixed: 119.99, atOrBelowFloor: true, aboveCeiling: false },
  { name: 'at both thresholds', tank: 140, mixed: 120, atOrBelowFloor: true, aboveCeiling: false },
  { name: 'above both thresholds', tank: 140.01, mixed: 120.01, atOrBelowFloor: false, aboveCeiling: true },
  { name: 'storage in the growth range', tank: 105, mixed: null, atOrBelowFloor: true, aboveCeiling: null },
  { name: 'zeroes', tank: 0, mixed: 0, atOrBelowFloor: true, aboveCeiling: false },
  { name: 'missing probes', tank: null, mixed: null, atOrBelowFloor: null, aboveCeiling: null },
]

export const safetyWording = /Legionella.*stored water should stay above 140 degrees Fahrenheit/
export const scaldWording = /scalding.*water at the tap should be no hotter than 120 degrees Fahrenheit/

export const pumpWording = {
  offline: "I can't tell if the heat pump is running. I can't reach the Pod to check.",
  loggerUnreadable: "I can't tell if the heat pump is running. I can't read the logger to check.",
  missing: "I can't tell if the heat pump is running. I don't have a current power reading.",
  zero: "No, the heat pump isn't running, and I'm seeing 0 watts.",
  stale: "My last heat pump reading is 16 minutes old, so it's stale. I can't tell if the heat pump is running now.",
  staleMissing: "My last Pod reading is 16 minutes old, so it's stale. It had no heat pump power reading. I can't tell if the heat pump is running now.",
}
