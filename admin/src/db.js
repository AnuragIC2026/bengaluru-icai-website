// One SQLite file (built into Node 22) holds the drafts, published versions, logins and activity log.
import { DatabaseSync } from 'node:sqlite'
import crypto from 'node:crypto'
import { SECTIONS } from './schema.js'

export function openDb(file) {
  // The database and its side files are readable only by the admin's own user.
  const umask = process.umask(0o077)
  const db = new DatabaseSync(file)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, section TEXT NOT NULL, pos REAL NOT NULL, data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL, updated_by TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS items_section ON items (section, pos);
    CREATE TABLE IF NOT EXISTS releases (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, who TEXT NOT NULL, note TEXT NOT NULL, content TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS users (email TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, password TEXT NOT NULL, must_change INTEGER NOT NULL DEFAULT 1, totp TEXT, totp_step INTEGER NOT NULL DEFAULT 0, last_login TEXT);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, email TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE, created INTEGER NOT NULL, seen INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, who TEXT NOT NULL, ip TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS files (name TEXT PRIMARY KEY, original TEXT NOT NULL, kind TEXT NOT NULL, bytes INTEGER NOT NULL, at TEXT NOT NULL, who TEXT NOT NULL);
  `)
  // Search details of uploaded files (added 31 Dec 2026). Older databases get the columns here.
  const have = new Set(db.prepare('PRAGMA table_info(files)').all().map((c) => c.name))
  for (const c of ['title', 'summary', 'keywords', 'alt']) if (!have.has(c)) db.exec(`ALTER TABLE files ADD COLUMN ${c} TEXT NOT NULL DEFAULT ''`)
  if (!have.has('before')) db.exec('ALTER TABLE files ADD COLUMN before INTEGER NOT NULL DEFAULT 0')
  for (const c of ['details_at', 'details_by']) if (!have.has(c)) db.exec(`ALTER TABLE files ADD COLUMN ${c} TEXT NOT NULL DEFAULT ''`)
  process.umask(umask)
  const cache = new Map()
  const q = (sql) => {
    if (!cache.has(sql)) cache.set(sql, db.prepare(sql))
    return cache.get(sql)
  }
  const tx = (fn) => {
    db.exec('BEGIN IMMEDIATE')
    try {
      const r = fn()
      db.exec('COMMIT')
      return r
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  return { q, tx, close: () => db.close() }
}

export const newId = () => crypto.randomBytes(9).toString('base64url')

const row = (r) => ({ ...JSON.parse(r.data), id: r.id, version: r.version, updatedAt: r.updated_at, updatedBy: r.updated_by })
export const listItems = (db, section) => db.q('SELECT * FROM items WHERE section = ? ORDER BY pos').all(section).map(row)

// Swaps all drafts for the given content. Used on the first start and by "Bring back this version".
export function loadContent(db, content, who) {
  const at = new Date().toISOString()
  const add = db.q('INSERT INTO items (id, section, pos, data, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)')
  db.tx(() => {
    for (const s of SECTIONS) {
      // A version saved before a section existed leaves that section as it is.
      if (content[s.key] === undefined) continue
      db.q('DELETE FROM items WHERE section = ?').run(s.key)
      const list = s.kind === 'list' ? content[s.key] : [content[s.key]]
      list.forEach((d, i) => add.run(s.kind === 'list' ? newId() : s.key, s.key, i + 1, JSON.stringify(d), at, who))
    }
  })
}

// The whole site content, in the shape tools/build_website.py reads.
export function exportContent(db) {
  const out = {}
  for (const s of SECTIONS) {
    const rows = db.q('SELECT data FROM items WHERE section = ? ORDER BY pos').all(s.key).map((r) => JSON.parse(r.data))
    out[s.key] = s.kind === 'list' ? rows : rows[0]
  }
  return out
}
