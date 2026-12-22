import { once } from 'node:events'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { fakePod } from '../packages/fake-pod/server.mjs'

export const repo = fileURLToPath(new URL('..', import.meta.url))
export const fixtureTime = Date.UTC(2026, 0, 1, 12)
export const iso = (time) => new Date(time).toISOString()

export function scratch(t) {
  const base = join(repo, '.local-build')
  mkdirSync(base, { mode: 0o700, recursive: true })
  const directory = mkdtempSync(join(base, 'test-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  return directory
}

export async function fake(t, options) {
  const pod = fakePod(options)
  pod.server.listen(0, '127.0.0.1')
  await once(pod.server, 'listening')
  t.after(() => new Promise((resolve) => pod.server.close(resolve)))
  return { pod, host: `127.0.0.1:${pod.server.address().port}` }
}

export function loggerFixture(t, { protocol = true, directory = scratch(t), rows = [{}] } = {}) {
  const path = join(directory, 'fixture.db')
  const db = new DatabaseSync(path)
  db.exec(`CREATE TABLE pod_status (
    timestamp TEXT PRIMARY KEY, tank_charge_pct REAL, tank_gal REAL, thermostat_call TEXT,
    sanco2_w REAL, circ_pump_gpm REAL, hot_water_gpm REAL, heater_output_btu REAL,
    air_handler_va REAL, hpac_va REAL
  )`)
  if (protocol) db.exec('CREATE TABLE pod_protocol_status (observed_at TEXT PRIMARY KEY, snapshot_json TEXT)')
  const write = (data, writer) => {
    const row = {
      time: fixtureTime, gallons: 48.6, call: 'Off', power: 1, circulation: 0, draw: 0,
      output: 0, air: 0, cooling: 0, tank: 138.2, mixed: 120.1, outdoor: 54.8, ...data,
    }
    // When a test changes only charge, construct the matching synthetic SOC.
    // Explicit pairs remain untouched so disagreement tests exercise raw input.
    if (!Object.hasOwn(data, 'gallons') && Number.isFinite(data.charge)) row.gallons = 218.9 * data.charge / 100
    if (!Object.hasOwn(data, 'charge')) row.charge = row.gallons == null ? null : Number((100 * Math.min(row.gallons, 218.9) / 218.9).toFixed(1))
    const connection = writer ?? new DatabaseSync(path)
    try {
      connection.exec('BEGIN')
      connection.prepare('INSERT OR REPLACE INTO pod_status VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(iso(row.time), row.charge, row.gallons, row.call, row.power, row.circulation, row.draw,
          row.output, row.air, row.cooling)
      if (protocol) {
        connection.prepare('INSERT OR REPLACE INTO pod_protocol_status VALUES (?, ?)')
          .run(iso(row.time), JSON.stringify({ T4: row.tank, T1: Object.hasOwn(row, 'supply') ? row.supply : row.tank, T10: row.mixed, OUTDOOR_TEMP: row.outdoor, SOC: row.rawGallons }))
      }
      connection.exec('COMMIT')
    } catch (error) {
      if (connection.isTransaction) connection.exec('ROLLBACK')
      throw error
    } finally {
      if (!writer) connection.close()
    }
  }
  db.close()
  for (const row of rows) write(row)
  return { path, write }
}

// Supply the minimum valid input for each catalog-wide contract check.
export function toolArguments({ required = [] }, range) {
  if (required.includes('showers')) return { showers: 2 }
  if (required.includes('hotGallons')) return { hotGallons: 5 }
  return required.includes('from') ? range : {}
}
