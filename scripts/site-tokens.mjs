import { writeFileSync } from 'node:fs'
import tokens from '../design-tokens.json' with { type: 'json' }

// Pages serves docs/ only, so materialize the shared design values as static CSS.
const { color, type, radiusPx, material, motion, spacingGridPt } = tokens
const variables = {
  ink: color.ink,
  paper: color.paper,
  muted: color.muted,
  'water-light': color.waterGradient.surface,
  'water-mid': color.waterGradient.middle,
  'water-deep': color.waterGradient.deep,
  'charge-green': color.charge.green,
  'charge-amber': color.charge.amber,
  'charge-red': color.charge.red,
  family: `-apple-system, "${type.appleFamily}", "${type.otherFamily}", system-ui, sans-serif`,
  'hero-min': `${type.hero.sizePt.min}px`,
  'hero-max': `${type.hero.sizePt.max}px`,
  'hero-weight': type.hero.weight,
  label: `${type.label.sizePt}pt`,
  tracking: `${type.label.trackingEm}em`,
  vessel: `${radiusPx.vessel}px`,
  card: `${radiusPx.card}px`,
  inner: `${radiusPx.cardMinimum}px`,
  chip: `${radiusPx.chip}px`,
  grid: `${spacingGridPt}px`,
  surface: `color-mix(in srgb, var(--paper) ${material.cardSurface.opacity * 100}%, transparent)`,
  hairline: `${material.hairline.widthPx}px solid color-mix(in srgb, ${material.hairline.color} ${material.hairline.opacity * 100}%, transparent)`,
  shadow: `${material.shadow.offsetXPx}px ${material.shadow.offsetYPx}px ${material.shadow.blurPx}px color-mix(in srgb, var(--ink) ${material.shadow.opacity * 100}%, transparent)`,
  backdrop: `saturate(${material.backdrop.saturation}) blur(${material.backdrop.blurPx}px)`,
  highlight: `color-mix(in srgb, white ${material.liquidHighlight.opacity * 100}%, transparent)`,
  motion: `${(motion.durationMs.min + motion.durationMs.max) / 2}ms ${motion.easing}`,
}
export const siteTokenStyles = [
  '/* Generated from design-tokens.json by scripts/site-tokens.mjs. */',
  ':root {',
  ...Object.entries(variables).map(([name, value]) => `  --${name}: ${value};`),
  '}',
  '',
].join('\n')

if (import.meta.main) writeFileSync(new URL('../docs/assets/tokens.css', import.meta.url), siteTokenStyles)
