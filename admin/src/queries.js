// Queries sent from the contact page. They live in their own small database, separate from the admin's,
// so the public form service never touches logins or website content.
// The form service adds queries; the admin lists them and marks them answered.
import { DatabaseSync } from 'node:sqlite'
import crypto from 'node:crypto'

export const TOPICS = ['Events and CPE', 'Students and courses', 'Membership', 'Payments and refunds', 'This website', 'Something else']
export const KEEP_MONTHS = 12

export function openQueries(file) {
  // Both server users (the form service and the admin) share one group, so the files are group writable.
  const umask = process.umask(0o007)
  const db = new DatabaseSync(file)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS queries (
      id TEXT PRIMARY KEY, at TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, mobile TEXT NOT NULL,
      topic TEXT NOT NULL, message TEXT NOT NULL, emailed_at TEXT, tries INTEGER NOT NULL DEFAULT 0,
      answered_at TEXT, answered_by TEXT);
    CREATE INDEX IF NOT EXISTS queries_at ON queries (at);
  `)
  process.umask(umask)
  const cache = new Map()
  const q = (sql) => {
    if (!cache.has(sql)) cache.set(sql, db.prepare(sql))
    return cache.get(sql)
  }
  return {
    add(x) {
      const id = crypto.randomBytes(9).toString('base64url')
      q('INSERT INTO queries (id, at, name, email, mobile, topic, message) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, new Date().toISOString(), x.name, x.email, x.mobile, x.topic, x.message)
      return id
    },
    get: (id) => q('SELECT * FROM queries WHERE id = ?').get(id),
    list: (limit = 500) => q('SELECT * FROM queries ORDER BY at DESC LIMIT ?').all(limit),
    unsent: () => q('SELECT * FROM queries WHERE emailed_at IS NULL AND tries < 20 ORDER BY at').all(),
    sent: (id) => q('UPDATE queries SET emailed_at = ? WHERE id = ?').run(new Date().toISOString(), id),
    tried: (id) => q('UPDATE queries SET tries = tries + 1 WHERE id = ?').run(id),
    answer: (id, who, done = true) => q('UPDATE queries SET answered_at = ?, answered_by = ? WHERE id = ?').run(done ? new Date().toISOString() : null, done ? who : null, id).changes,
    remove: (id) => q('DELETE FROM queries WHERE id = ?').run(id).changes,
    countToday: () => q("SELECT COUNT(*) AS n FROM queries WHERE at >= ?").get(new Date(Date.now() - 86_400_000).toISOString()).n,
    // The form tells people their details are deleted after 12 months, so they are.
    purge: () => q('DELETE FROM queries WHERE at < ?').run(new Date(Date.now() - KEEP_MONTHS * 30.5 * 86_400_000).toISOString()).changes,
    close: () => db.close(),
  }
}
