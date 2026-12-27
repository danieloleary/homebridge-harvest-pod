import { closeSync, constants, fchmodSync, fstatSync, lstatSync, openSync, mkdirSync, readdirSync, realpathSync, rmSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { PodError } from './model.mjs'

export const snapshotName = () => 'snapshot-' + process.pid + '-' + randomUUID()

function isAlive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    // Another Homebridge process may run as a different user.
    return error.code !== 'ESRCH'
  }
}

// A backup can restore wider permissions. Only tighten a private database
// through its open descriptor, never a linked file or the external logger.
export function preparePrivateDatabase(path) {
  const fd = openSync(path, constants.O_NOFOLLOW | constants.O_CREAT | constants.O_RDWR, 0o600)
  try {
    const file = fstatSync(fd)
    if (file.isFile() && file.nlink === 1 && (file.mode & 0o077)) fchmodSync(fd, 0o600)
  } finally {
    closeSync(fd)
  }
}

export function pluginStorage(storagePath) {
  if (!storagePath || !isAbsolute(storagePath)) {
    throw new PodError('storage_unavailable', 'Homebridge storage is required for local telemetry files.')
  }
  const root = join(realpathSync(storagePath), 'homebridge-harvest-pod')
  mkdirSync(root, { recursive: true, mode: 0o700 })
  if (!lstatSync(root).isDirectory()) {
    throw new PodError('storage_unavailable', 'Harvest storage needs a private directory inside Homebridge storage.')
  }
  return root
}

export function reapSnapshots(storagePath) {
  if (!storagePath || !isAbsolute(storagePath)) return
  const root = join(realpathSync(storagePath), 'homebridge-harvest-pod')
  if (!lstatSync(root, { throwIfNoEntry: false })?.isDirectory()) return
  // Each process leases its own directories. Leave live leases and other
  // Homebridge files alone when a previous child dies before shutdown.
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const match = /^snapshot-([1-9]\d{0,9})-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.exec(entry.name)
    if (entry.isDirectory() && match && Number(match[1]) <= 0x7fffffff && !isAlive(Number(match[1]))) {
      rmSync(join(root, entry.name), { recursive: true, force: true })
    }
  }
}

export function snapshotDirectory(storagePath, name) {
  const root = pluginStorage(storagePath)
  reapSnapshots(storagePath)
  const directory = join(root, name)
  mkdirSync(directory, { mode: 0o700 })
  return directory
}

export function removeSnapshot(storagePath, name) {
  const root = join(realpathSync(storagePath), 'homebridge-harvest-pod')
  if (lstatSync(root, { throwIfNoEntry: false })?.isDirectory()) {
    rmSync(join(root, name), { recursive: true, force: true })
  }
}
