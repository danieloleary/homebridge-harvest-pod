// The API census establishes these plumbing points for the legacy layout.
// Supply can cool at rest. It is never evidence for a tank-top position.
const legacy = { supply: 'T1', inlet: 'T2', return: 'T3', mixed: 'T10' }
const roles = new Map([
  ['tank top', 'top'], ['hot tank top', 'top'], ['top of tank', 'top'], ['tank supply', 'supply'],
  ['cold inlet', 'inlet'], ['hydronic return', 'return'], ['mixed hot water', 'mixed'],
])
const channel = /^T(?:[1-9]|1[0-9]|20)$/
const valid = f => Number.isFinite(f) && f >= -40 && f <= 250 ? f : null

// Explicit maps are authoritative. Never complete a partial map with guesses
// from probe order or temperature. Keep free-form installation text private.
function positions(sensors) {
  const points = {}
  if (sensors && typeof sensors === 'object' && !Array.isArray(sensors)) {
    for (const [key, descriptor] of Object.entries(sensors)) {
      if (!channel.test(key) || typeof descriptor?.label !== 'string') continue
      const role = roles.get(descriptor.label.trim().toLowerCase())
      if (!role) continue
      points[role] = Object.hasOwn(points, role) || (Object.hasOwn(descriptor, 'installed') && descriptor.installed !== true) ||
        !['F', '°F'].includes(descriptor.unit) ? null : key
    }
  }
  return points
}

export function decodeProbes(raw, sensors, ...additional) {
  const labeled = sensors !== undefined
  const points = labeled ? positions(sensors) : legacy
  // Compare channel identities even when the readings happen to be equal.
  for (const layout of additional) {
    const other = positions(layout)
    for (const role of Object.keys(points)) {
      if (points[role] !== other[role]) points[role] = null
    }
  }
  const read = role => points[role] ? valid(raw[points[role]]) : null
  const headline = labeled ? 'top' : 'supply'
  return {
    tankTemp: read(headline), hotWaterTemp: read('mixed'),
    supply: read('supply'), inlet: read('inlet'), returning: read('return'),
    ...(labeled && { tankPoint: read('top') === null ? 'unavailable' : 'top' }),
  }
}
