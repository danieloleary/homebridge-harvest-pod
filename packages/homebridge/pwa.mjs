import { designTokens as tokens } from '../core/presentation.mjs'

export const pwaAssets = {
  '/pwa/': ['pwa/glance.html', 'text/html; charset=utf-8'],
  '/pwa/battery.css': ['pwa/battery.css', 'text/css; charset=utf-8'],
  '/pwa/battery.js': ['pwa/battery.js', 'text/javascript; charset=utf-8'],
  '/pwa/glance.css': ['pwa/glance.css', 'text/css; charset=utf-8'],
  '/pwa/glance.js': ['pwa/glance.js', 'text/javascript; charset=utf-8'],
  '/pwa/sw.js': ['pwa/sw.js', 'text/javascript; charset=utf-8'],
  '/pwa/manifest.webmanifest': ['pwa/manifest.webmanifest', 'application/manifest+json'],
  '/pwa/icon-192.png': ['pwa/icon-192.png', 'image/png'],
  '/pwa/icon-512.png': ['pwa/icon-512.png', 'image/png'],
  '/pwa/harv.png': ['../../../../docs/images/harv/harv-model-sheet.png', 'image/png'],
}

// The public stylesheet is derived from the same design source as the dashboard.
const { color, type, radiusPx, material, motion, freshness, spacingGridPt } = tokens
const variables = {
  ink: color.ink, paper: color.paper, muted: color.muted,
  'water-light': color.waterGradient.surface, 'water-mid': color.waterGradient.middle,
  'water-deep': color.waterGradient.deep, 'heat-low': color.heatGradient.lowCharge,
  'heat-high': color.heatGradient.highCharge,
  'charge-green': color.charge.green, 'charge-amber': color.charge.amber, 'charge-red': color.charge.red,
  family: `-apple-system, "${type.appleFamily}", "${type.otherFamily}", system-ui, sans-serif`,
  'hero-size': `${type.hero.sizePt.max}px`, 'hero-weight': type.hero.weight,
  'label-size': `${type.label.sizePt}pt`, tracking: `${type.label.trackingEm}em`,
  card: `${radiusPx.card}px`, chip: `${radiusPx.chip}px`, grid: `${spacingGridPt}px`,
  frost: `saturate(${freshness.stale.saturation}) opacity(${freshness.stale.opacity})`,
  transition: `${(motion.durationMs.min + motion.durationMs.max) / 2}ms ${motion.easing}`,
  surface: `color-mix(in srgb, var(--paper) ${material.cardSurface.opacity * 100}%, transparent)`,
  hairline: `${material.hairline.widthPx}px solid color-mix(in srgb, ${material.hairline.color} ${material.hairline.opacity * 100}%, transparent)`,
  backdrop: `saturate(${material.backdrop.saturation}) blur(${material.backdrop.blurPx}px)`,
  shadow: `${material.shadow.offsetXPx}px ${material.shadow.offsetYPx}px ${material.shadow.blurPx}px color-mix(in srgb, var(--ink) ${material.shadow.opacity * 100}%, transparent)`,
}
export const tokenStyles = `:root{${Object.entries(variables).map(([name, value]) => `--${name}:${value}`).join(';')}}`

// Project only the fields used for the household glance. All estimates are
// from the shared brain read; this route never refreshes or contacts the Pod.
export function glance({ meta, answers }) {
  const tank = answers.tank_state
  const capacity = answers.showers_available
  const refill = answers.time_to_full
  return {
    source: meta.source, status: meta.status, observedAt: meta.observedAt, ageSeconds: meta.ageSeconds,
    tankF: tank.tank_temp_f, mixedF: tank.hot_water_temp_f,
    t1F: tank.t1_probe_f, t10F: tank.t10_probe_f,
    notice: meta.thermalNotice ?? null,
    percent: tank.percent ?? null, gallons: tank.equivalentGallons ?? null,
    capacityGallons: tank.capacityEquivalentGallons ?? null,
    showers: capacity.showers_available, baths: capacity.baths_available,
    reserveSource: capacity.reserve_source, confidence: capacity.confidence,
    refillMinutes: refill.minutes_to_full, charging: refill.charging,
  }
}
