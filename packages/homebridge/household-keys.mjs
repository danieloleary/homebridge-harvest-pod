import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const maxKeys = 32
// The plus sign keeps these keys outside the existing owner key format.
const householdBearer = /^Bearer hp-tank\+[a-f0-9]{48}$/
const fingerprint = (key) => createHash('sha256').update(key).digest()

export function openHouseholdKeys(storagePath) {
  const directory = join(storagePath, 'harvest-pod')
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(join(directory, 'access.sqlite'), { timeout: 100 })
  try {
    // The settings worker and child bridge share this store. SQLite makes
    // each change atomic and the listener checks the current row each time.
    db.exec(`CREATE TABLE IF NOT EXISTS household_keys (
      id TEXT PRIMARY KEY, label TEXT NOT NULL, createdAt TEXT NOT NULL, fingerprint BLOB NOT NULL UNIQUE
    )`)
    const list = db.prepare('SELECT id, label, createdAt FROM household_keys ORDER BY createdAt, id')
    const add = db.prepare(`INSERT INTO household_keys (id, label, createdAt, fingerprint)
      SELECT ?, ?, ?, ? WHERE (SELECT count(*) FROM household_keys) < ?`)
    const find = db.prepare('SELECT id FROM household_keys WHERE fingerprint = ?')
    const remove = db.prepare('DELETE FROM household_keys WHERE id = ?')
    return {
      list: () => list.all(),
      generate(label) {
        if (typeof label !== 'string' || !label.trim() || label.length > 48 || /[\u0000-\u001f\u007f]/u.test(label)) {
          throw new RangeError('Enter a key name of 1 to 48 characters.')
        }
        const key = 'hp-tank+' + randomBytes(24).toString('hex')
        const record = { id: randomBytes(12).toString('hex'), label: label.trim(), createdAt: new Date().toISOString() }
        if (!add.run(record.id, record.label, record.createdAt, fingerprint('Bearer ' + key), maxKeys).changes) {
          throw new RangeError('Revoke a household key before adding another (limit 32).')
        }
        return { ...record, key }
      },
      identify(header) {
        if (!householdBearer.test(header)) return null
        return find.get(fingerprint(header))?.id ?? null
      },
      revoke(id) {
        if (typeof id !== 'string' || !/^[a-f0-9]{24}$/.test(id)) throw new RangeError('Choose a household key to revoke.')
        remove.run(id)
        return list.all()
      },
      close: () => db.close(),
    }
  } catch (error) {
    db.close()
    throw error
  }
}
