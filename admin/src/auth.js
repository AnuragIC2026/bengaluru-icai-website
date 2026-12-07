// Passwords (scrypt), two-step codes (TOTP, RFC 6238), lockout and sessions. Same rules as the event portal, separate logins.
import crypto from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(crypto.scrypt)
const COST = { N: 2 ** 16, r: 8, p: 1, maxmem: 128 * 2 ** 20 }
export const sha = (t) => crypto.createHash('sha256').update(t).digest('hex')

export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16)
  return `s1.${salt.toString('base64url')}.${(await scrypt(pw, salt, 32, COST)).toString('base64url')}`
}

const DUMMY = `s1.${Buffer.alloc(16).toString('base64url')}.${Buffer.alloc(32).toString('base64url')}`
// Does the same work when the user does not exist, so timing does not reveal valid emails.
export async function checkPassword(pw, stored) {
  const [, salt, want] = (stored || DUMMY).split('.')
  const got = await scrypt(pw, Buffer.from(salt, 'base64url'), 32, COST)
  return crypto.timingSafeEqual(got, Buffer.from(want, 'base64url')) && !!stored
}

export function passwordProblem(pw, email = '') {
  const p = String(pw || '')
  if (p.length < 12) return 'Use at least 12 characters.'
  if (p.length > 200) return 'That password is too long.'
  if (new Set(p).size < 6) return 'That password is too easy to guess.'
  if (/password|icai|bengaluru|bangalore|12345|qwerty/i.test(p) || (email && p.toLowerCase().includes(email.split('@')[0].toLowerCase()))) return 'Leave out your name, the branch name and common words like password.'
  return ''
}

// Easy to read out over the phone: no 0/O or 1/l.
export const tempPassword = () => Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[crypto.randomInt(31)]).join('')).join('-')

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
export const newSecret = () => Array.from(crypto.randomBytes(32), (b) => B32[b & 31]).join('')

export function codeAt(secret, step) {
  const bits = [...secret].map((c) => B32.indexOf(c).toString(2).padStart(5, '0')).join('')
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)))
  const msg = Buffer.alloc(8)
  msg.writeBigUInt64BE(BigInt(step))
  const h = crypto.createHmac('sha1', key).update(msg).digest()
  const o = h[19] & 15
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

// Returns the time step that matched, to block reuse, or 0. Allows 30 seconds of clock drift either way.
export function verifyCode(secret, code, now = Date.now()) {
  const c = String(code || '').replace(/\s/g, '')
  if (!/^\d{6}$/.test(c)) return 0
  const step = Math.floor(now / 30000)
  return [step, step - 1, step + 1].find((s) => crypto.timingSafeEqual(Buffer.from(codeAt(secret, s)), Buffer.from(c))) || 0
}

export const otpauthUrl = (secret, email) => `otpauth://totp/${encodeURIComponent('ICAI Bengaluru Website')}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent('ICAI Bengaluru Website')}`

// Two-step secrets are stored encrypted with DATA_KEY, so a copied database alone cannot make codes.
const keyFrom = (k) => crypto.createHash('sha256').update(`icai-site-totp:${k}`).digest()
export function seal(secret, dataKey) {
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', keyFrom(dataKey), iv)
  return [iv, Buffer.concat([c.update(secret, 'utf8'), c.final()]), c.getAuthTag()].map((b) => b.toString('base64url')).join('.')
}
export function unseal(sealed, dataKey) {
  try {
    const [iv, enc, tag] = sealed.split('.').map((b) => Buffer.from(b, 'base64url'))
    const d = crypto.createDecipheriv('aes-256-gcm', keyFrom(dataKey), iv, { authTagLength: 16 })
    d.setAuthTag(tag)
    return Buffer.concat([d.update(enc), d.final()]).toString('utf8')
  } catch {
    return ''
  }
}

// Counts tries per key in memory. A restart clears it, which only ever unlocks early.
export function createLimiter(max, windowMs) {
  const map = new Map()
  const get = (k) => {
    const v = map.get(k)
    return v && v.until > Date.now() ? v : null
  }
  return {
    blocked: (k) => (get(k)?.count || 0) >= max,
    hit(k) {
      if (map.size > 5000) for (const [x, v] of map) if (v.until <= Date.now()) map.delete(x)
      const v = get(k) || { count: 0 }
      map.set(k, { count: v.count + 1, until: Date.now() + windowMs })
    },
    // Takes one counted try back.
    undo(k) {
      const v = get(k)
      if (v) v.count = Math.max(0, v.count - 1)
    },
    clear: (k) => map.delete(k),
  }
}
