// Logins from the server's command line:
//   npm run user -- add name@icai.org "Full Name" admin     make a login (admin or editor) and print a temporary password
//   npm run user -- reset name@icai.org                     new temporary password, two-step login off, signed out everywhere
//   npm run user -- list
import fs from 'node:fs'
import path from 'node:path'
import { loadConfig } from './config.js'
import { openDb } from './db.js'
import { hashPassword, tempPassword } from './auth.js'

const cfg = loadConfig()
fs.mkdirSync(cfg.dataDir, { recursive: true })
const db = openDb(path.join(cfg.dataDir, 'site.db'))
const [cmd, rawEmail, name, role = 'editor'] = process.argv.slice(2)
const email = String(rawEmail || '').trim().toLowerCase()
const say = (pw) => console.log(`Temporary password for ${email}: ${pw}\nThey choose their own at the first login.`)

if (cmd === 'add' && /^\S+@\S+\.\S+$/.test(email) && name && ['admin', 'editor'].includes(role)) {
  const pw = tempPassword()
  db.q('INSERT INTO users (email, name, role, password) VALUES (?, ?, ?, ?)').run(email, name, role, await hashPassword(pw))
  say(pw)
} else if (cmd === 'reset' && email) {
  const pw = tempPassword()
  const r = db.q('UPDATE users SET password = ?, must_change = 1, totp = NULL, totp_step = 0 WHERE email = ?').run(await hashPassword(pw), email)
  db.q('DELETE FROM sessions WHERE email = ?').run(email)
  if (r.changes) say(pw)
  else console.log('No such login.')
} else if (cmd === 'list') {
  for (const u of db.q('SELECT * FROM users ORDER BY email').all()) console.log(`${u.email}  ${u.name}  ${u.role}  two-step: ${u.totp ? 'on' : 'OFF'}  last login: ${u.last_login || 'never'}`)
} else {
  console.log('Use: npm run user -- add EMAIL "NAME" admin|editor   or   reset EMAIL   or   list')
  process.exitCode = 1
}
db.close()
