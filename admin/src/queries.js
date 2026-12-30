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
    -- Members signed up for branch updates (the e-subscription page). One row per membership number.
    CREATE TABLE IF NOT EXISTS subscribers (
      membership_no TEXT PRIMARY KEY, surname TEXT NOT NULL, first_name TEXT NOT NULL, middle_name TEXT NOT NULL,
      address TEXT NOT NULL, city TEXT NOT NULL, mobile TEXT NOT NULL, email TEXT NOT NULL,
      email_updates INTEGER NOT NULL, consent_at TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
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
    // Signing up again with the same membership number updates the details, so the page also works as "update my contact details"
    subscribe(x) {
      const now = new Date().toISOString()
      const had = !!q('SELECT 1 FROM subscribers WHERE membership_no = ?').get(x.membershipNo)
      q(`INSERT INTO subscribers (membership_no, surname, first_name, middle_name, address, city, mobile, email, email_updates, consent_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(membership_no) DO UPDATE SET surname = excluded.surname, first_name = excluded.first_name, middle_name = excluded.middle_name,
           address = excluded.address, city = excluded.city, mobile = excluded.mobile, email = excluded.email,
           email_updates = excluded.email_updates, consent_at = excluded.consent_at, updated_at = excluded.updated_at`)
        .run(x.membershipNo, x.surname, x.firstName, x.middleName, x.address, x.city, x.mobile, x.email, x.emailUpdates ? 1 : 0, now, now, now)
      return had ? 'updated' : 'new'
    },
    subscribers: () => q('SELECT * FROM subscribers ORDER BY updated_at DESC').all(),
    unsubscribe: (no) => q('DELETE FROM subscribers WHERE membership_no = ?').run(String(no)).changes > 0,
    signupsToday: () => q('SELECT COUNT(*) AS n FROM subscribers WHERE updated_at >= ?').get(new Date(Date.now() - 86_400_000).toISOString()).n,
    close: () => db.close(),
  }
}
