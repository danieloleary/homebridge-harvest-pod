import { closeSync, ftruncateSync, openSync, readSync,
  realpathSync, rmSync, statSync, writeSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { PodError } from './model.mjs'

const SNAPSHOT_ATTEMPTS = 3
const SNAPSHOT_FILES = ['', '-wal', '-journal']
const MAX_SNAPSHOT_BYTES = 128 * 1024 * 1024

function fileState(path) {
  const stat = statSync(path, { bigint: true, throwIfNoEntry: false })
  if (!stat) return null
  if (!stat.isFile()) throw new PodError('logger_unreadable', 'The logger database and its sidecars must be regular files.')
  return { size: Number(stat.size), version: [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join(':') }
}

const sourceState = (path) => SNAPSHOT_FILES.map((suffix) => fileState(path + suffix))
const sameState = (left, right) => left.every((file, index) => file?.version === right[index]?.version)

function readBlock(fd, buffer, length, position) {
  let offset = 0
  while (offset < length) {
    const count = readSync(fd, buffer, offset, length - offset, position + offset)
    if (!count) break
    offset += count
  }
  return offset
}

function writeBlock(fd, buffer, start, end, position) {
  for (let offset = start; offset < end;) {
    offset += writeSync(fd, buffer, offset, end - offset, position + offset)
  }
}

function updateCopy(source, destination, size) {
  const previous = fileState(destination)
  // Scan large blocks, then write only changed pages. A growing database
  // normally changes a few pages per commit.
  const block = Buffer.allocUnsafe(64 * 1024)
  const existing = Buffer.allocUnsafe(block.length)
  const input = openSync(source, 'r')
  try {
    const output = openSync(destination, previous ? 'r+' : 'wx', 0o600)
    try {
      for (let position = 0; position < size; position += block.length) {
        const length = Math.min(block.length, size - position)
        if (readBlock(input, block, length, position) !== length) return
        if (!previous) {
          writeBlock(output, block, 0, length, position)
          continue
        }
        const available = readBlock(output, existing, length, position)
        if (available === length && block.subarray(0, length).equals(existing.subarray(0, length))) continue
        for (let offset = 0; offset < length; offset += 4096) {
          const end = Math.min(offset + 4096, length)
          if (end <= available && block.subarray(offset, end).equals(existing.subarray(offset, end))) continue
          writeBlock(output, block, offset, end, position)
        }
      }
      if (previous && previous.size > size) ftruncateSync(output, size)
    } finally {
      closeSync(output)
    }
  } finally {
    closeSync(input)
  }
}

function copySnapshot(path, destination) {
  // Keep a hot rollback journal with legacy databases so SQLite can detect
  // an interrupted write. WAL databases carry their committed pages in -wal.
  for (let attempt = 0; attempt < SNAPSHOT_ATTEMPTS; attempt++) {
    const before = sourceState(path)
    if (before[0] === null) break
    if (before.reduce((size, file) => size + (file?.size ?? 0), 0) > MAX_SNAPSHOT_BYTES) {
      throw new PodError('history_limit', 'The logger database and its sidecars exceed the 128 MiB snapshot limit.')
    }
    try {
      for (const [index, suffix] of SNAPSHOT_FILES.entries()) {
        if (before[index] === null) rmSync(destination + suffix, { force: true })
        else updateCopy(path + suffix, destination + suffix, before[index].size)
      }
    } catch (error) {
      if (error.code === 'ENOENT') continue
      throw error
    }
    // A checkpoint or truncation can race a copy. Retry if either file set changed.
    if (sameState(before, sourceState(path))) return before
  }
  throw new PodError('logger_unavailable', 'The logger database changed or disappeared while it was being copied.')
}

function usesWal(path) {
  // Inspect the file format before SQLite can create WAL sidecars on the source.
  const fd = openSync(path, 'r')
  try {
    const versions = Buffer.alloc(2)
    return readSync(fd, versions, 0, versions.length, 18) === versions.length && versions.includes(2)
  } finally {
    closeSync(fd)
  }
}

function openReadOnly(path, exclusive = false) {
  const db = new DatabaseSync(path, { readOnly: true, allowExtension: false })
  try {
    // If the writer switches to WAL after we inspect the header, exclusive
    // locking mode keeps SQLite from opening a shared-memory file on the source.
    if (exclusive) db.exec('PRAGMA locking_mode = EXCLUSIVE')
    db.exec('PRAGMA query_only = ON; PRAGMA trusted_schema = OFF; PRAGMA temp_store = MEMORY;')
    return db
  } catch (error) {
    db.close()
    throw error
  }
}

export function openLogger(path, scratch, retained) {
  try {
    const source = realpathSync(path)
    const version = sourceState(source)
    if (version[0] === null) throw new PodError('logger_unavailable', 'The logger database could not be found.')
    if (retained.db && retained.source === source && sameState(retained.version, version)) return retained.db
    if (retained.db) {
      retained.db.close()
      retained.db = undefined
      // SQLite builds an index only beside the private WAL. A refreshed copy
      // needs its own index because the original WAL may have checkpointed.
      rmSync(scratch.destination() + '-shm', { force: true })
    }

    if (usesWal(source)) {
      retained.version = copySnapshot(source, scratch.destination())
      if (usesWal(scratch.destination())) {
        retained.source = source
        retained.db = openReadOnly(scratch.destination())
        return retained.db
      }
      // The source switched modes before copying. Use a read lock for a
      // rollback snapshot rather than relying on a byte copy made unlocked.
    }
    const db = openReadOnly(source, true)
    if (!scratch.keep) return db
    try {
      // Hold a rollback-mode read lock through the copy. The logger can
      // commit again as soon as we have an independent snapshot.
      db.exec('BEGIN; PRAGMA schema_version;')
      retained.version = copySnapshot(source, scratch.destination())
    } finally {
      db.close()
    }
    retained.source = source
    retained.db = openReadOnly(scratch.destination())
    return retained.db
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    throw new PodError('logger_unavailable', 'The logger database could not be found.', { cause: error })
  }
}
