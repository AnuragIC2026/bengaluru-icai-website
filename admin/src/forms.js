// The query form service: the one public door on the website that accepts data.
// It does one job: take a query from the contact page, save it, email it to the branch.
// It runs as its own server user with its own small database (see queries.js), and has no access
// to the admin's logins or the website content.
//
//   GET  /api/query/start   a short lived token, so a form filled in by a script in under 3 seconds is refused
//   POST /api/query         the query itself, as JSON
//   GET  /api/captcha       a picture captcha for the e-subscription page (see captcha.js)
//   POST /api/subscribe     a member signing up for branch updates, or updating their details
import crypto from 'node:crypto'
import dns from 'node:dns/promises'
import http from 'node:http'
import { pathToFileURL } from 'node:url'
import { TOPICS } from './queries.js'

const MIN = 60_000
const LIMITS = { name: 80, email: 120, mobile: 16, message: 2000 }
const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
  res.end(JSON.stringify(body))
}
// Control characters out, spaces tidied. Line breaks are kept in the message only.
const clean = (v, keepLines = false) => String(v ?? '').replace(keepLines ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
const EMAIL = /^[^\s@<>()",;:]{1,64}@[A-Za-z0-9.-]{1,180}\.[A-Za-z]{2,24}$/
const MOBILE = /^\+?[0-9 ]{10,15}$/

export function formsConfig(env = process.env) {
  const prod = env.NODE_ENV === 'production'
  const site = (env.SITE_URL || 'https://bangaloreicai.org').replace(/\/$/, '')
  const cfg = {
    prod,
    host: env.FORMS_HOST || '127.0.0.1',
    port: Number(env.FORMS_PORT || 4101),
    db: env.QUERIES_DB || 'queries.db',
    key: env.FORMS_KEY || (prod ? '' : 'local-testing-only'),
    // Pages on these addresses may send queries. www is the same site.
    origins: (env.FORM_ORIGINS || `${site},${site.replace('://', '://www.')}`).split(',').map((x) => x.trim()).filter(Boolean),
    to: env.QUERY_TO || 'bangalore@icai.org',
    from: env.MAIL_FROM || env.SMTP_USER || '',
    smtp: env.SMTP_HOST ? { host: env.SMTP_HOST, port: Number(env.SMTP_PORT || 587), secure: env.SMTP_PORT === '465', auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS || '' } : undefined } : null,
    perAddress: Number(env.QUERIES_PER_HOUR || 5),
    perDay: Number(env.QUERIES_PER_DAY || 200),
  }
  if (prod && cfg.key.length < 32) throw new Error('Set FORMS_KEY to a long random value (openssl rand -hex 32).')
  return cfg
}

export function checkQuery(body) {
  const x = {
    name: clean(body.name),
    email: clean(body.email).toLowerCase(),
    mobile: clean(body.mobile),
    topic: clean(body.topic),
    message: clean(body.message, true),
  }
  if (x.name.length < 2) return [null, 'Please enter your name.']
  if (!EMAIL.test(x.email)) return [null, 'Please enter a valid email address, so the branch can reply.']
  if (x.mobile && !MOBILE.test(x.mobile)) return [null, 'Please enter a valid mobile number, or leave it empty.']
  if (!TOPICS.includes(x.topic)) return [null, 'Please choose what your query is about.']
  if (x.message.length < 10) return [null, 'Please write a little more about your query.']
  for (const [k, n] of Object.entries(LIMITS)) if (x[k].length > n) return [null, `That is too long. Please keep it under ${n} characters.`]
  // Spam usually comes full of links. A real query rarely needs more than two.
  if ((x.message.match(/https?:\/\/|www\./gi) || []).length > 2) return [null, 'Please remove some of the links and send it again.']
  return [x, '']
}

const NAME = /^[\p{L}][\p{L}\p{M} .'-]*$/u
// Indian mobile numbers: 10 digits starting 6 to 9, with or without +91, 91 or 0 in front
export function mobileNumber(v) {
  let d = String(v || '').replace(/[\s()-]/g, '')
  if (d.startsWith('+91')) d = d.slice(3)
  else if (d.length === 12 && d.startsWith('91')) d = d.slice(2)
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1)
  return /^[6-9]\d{9}$/.test(d) ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : ''
}

export function checkSubscription(body) {
  const x = {
    membershipNo: clean(body.membershipNo).replace(/\s/g, ''),
    surname: clean(body.surname), firstName: clean(body.firstName), middleName: clean(body.middleName),
    address: clean(body.address), city: clean(body.city),
    mobile: mobileNumber(body.mobile), email: clean(body.email).toLowerCase(),
    emailUpdates: body.emailUpdates === true, consent: body.consent === true,
  }
  if (!/^\d{6}$/.test(x.membershipNo)) return [null, 'Please enter your 6 digit ICAI membership number.', 'membershipNo']
  if (!x.surname || !NAME.test(x.surname) || x.surname.length > 60) return [null, 'Please enter your surname.', 'surname']
  if (!x.firstName || !NAME.test(x.firstName) || x.firstName.length > 60) return [null, 'Please enter your first name.', 'firstName']
  if (x.middleName && (!NAME.test(x.middleName) || x.middleName.length > 60)) return [null, 'Please check your middle name, or leave it empty.', 'middleName']
  if (x.address.length < 5 || x.address.length > 300) return [null, 'Please enter your professional address as per ICAI records.', 'address']
  if (x.city.length < 2 || x.city.length > 60) return [null, 'Please enter your city.', 'city']
  if (!x.mobile) return [null, 'Please enter a valid 10 digit Indian mobile number.', 'mobile']
  if (!EMAIL.test(x.email)) return [null, 'Please enter a valid email address.', 'email']
  if (!x.consent) return [null, 'Please tick the declaration to subscribe.', 'consent']
  return [x, '', '']
}

// Does the email's domain accept mail? Catches typos like gmial.com. Never blocks a member because of our own DNS:
// the big providers are not looked up at all, and if a lookup fails, gmail.com is tried too. If that also fails,
// the problem is on our side, so the address is accepted.
const KNOWN_MAIL = new Set(['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.in', 'yahoo.in', 'outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'rediffmail.com', 'icai.org', 'icai.in', 'zoho.com', 'zohomail.in', 'proton.me', 'protonmail.com'])
export async function domainTakesMail(email, resolve = dns.resolveMx) {
  const domain = email.split('@')[1]
  if (KNOWN_MAIL.has(domain)) return true
  const look = async (d) => {
    let timer
    try {
      const mx = await Promise.race([resolve(d), new Promise((_, no) => { timer = setTimeout(() => no(Object.assign(new Error('slow'), { code: 'ETIMEOUT' })), 4000) })])
      return Array.isArray(mx) && mx.some((m) => m && m.exchange) ? 'yes' : 'no'
    } catch (e) {
      return ['ENOTFOUND', 'ENODATA', 'NXDOMAIN'].includes(e.code) ? 'no' : 'unsure'
    } finally { clearTimeout(timer) }
  }
  const r = await look(domain)
  if (r !== 'no') return true
  return (await look('gmail.com')) !== 'yes' ? true : false
}

export function createForms(cfg, store, mailer, log = console, extra = {}) {
  const captcha = extra.captcha || null
  const mailCheck = extra.domainTakesMail || domainTakesMail
  const sign = (t) => crypto.createHmac('sha256', cfg.key).update(`query:${t}`).digest('base64url')
  const token = () => { const t = Date.now(); return `${t}.${sign(t)}` }
  const tokenOk = (v) => {
    const [t, s] = String(v || '').split('.')
    const age = Date.now() - Number(t)
    if (!t || !s || !(age >= 3000 && age <= 2 * 60 * MIN)) return false
    const want = Buffer.from(sign(t)), got = Buffer.from(s)
    return want.length === got.length && crypto.timingSafeEqual(want, got)
  }
  // Counts per visitor, kept in memory only and keyed by a hash: no addresses are stored anywhere.
  const seen = new Map()
  const tooMany = (ip) => {
    const k = crypto.createHash('sha256').update(cfg.key + ip).digest('base64url')
    const now = Date.now()
    const list = (seen.get(k) || []).filter((t) => now - t < 60 * MIN)
    if (list.length >= cfg.perAddress) { seen.set(k, list); return true }
    list.push(now)
    seen.set(k, list)
    if (seen.size > 5000) for (const [kk, v] of seen) if (!v.some((t) => now - t < 60 * MIN)) seen.delete(kk)
    return false
  }

  async function deliver(q) {
    if (!mailer) return false
    try {
      await mailer.sendMail({
        from: { name: 'ICAI Bengaluru Branch website', address: cfg.from },
        to: cfg.to,
        replyTo: { name: q.name, address: q.email },
        subject: `Website query: ${q.topic}, from ${q.name}`,
        text: `A query was sent from the contact page of the website.\n\nName: ${q.name}\nEmail: ${q.email}\nMobile: ${q.mobile || 'not given'}\nAbout: ${q.topic}\nSent: ${new Date(q.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}\n\n${q.message}\n\nReply to this email to answer ${q.name} directly. Mark it answered in the website admin, under Queries.\n`,
      })
      store.sent(q.id)
      return true
    } catch (e) {
      store.tried(q.id)
      log.error(`Query email failed, will retry: ${e.message}`)
      return false
    }
  }

  const ORIGIN_OK = (o) => !cfg.prod && (!o || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o)) || cfg.origins.includes(o)

  async function readJson(req, res) {
    if (!ORIGIN_OK(req.headers.origin)) { json(res, 403, { error: 'This form can only be sent from the website.' }); return null }
    if (!String(req.headers['content-type'] || '').startsWith('application/json')) { json(res, 415, { error: 'Send the form as JSON.' }); return null }
    let raw = ''
    for await (const chunk of req) {
      raw += chunk
      if (raw.length > 8192) { json(res, 413, { error: 'That is too long.' }); return null }
    }
    let body
    try { body = JSON.parse(raw) } catch { body = null }
    if (!body || typeof body !== 'object') { json(res, 400, { error: 'The form did not arrive properly. Please try again.' }); return null }
    return body
  }

  // The e-subscription page: a member signs up for branch updates, or updates their details
  async function subscribe(req, res, ip) {
    if (!captcha) return json(res, 503, { error: `Sign ups are not open right now. Please email ${cfg.to}.` })
    const body = await readJson(req, res)
    if (!body) return
    if (body.website) return json(res, 200, { ok: true, status: 'new' })
    const c = captcha.check(body.captchaToken, body.captcha)
    if (c === 'fast') return json(res, 400, { error: 'Please wait a moment and send it again.', retry: true })
    if (c !== 'ok') return json(res, 400, { error: c === 'wrong' ? 'The letters did not match the picture. Please type the new ones.' : 'Please type the letters in the new picture.', newCaptcha: true, field: 'captcha' })
    const [x, problem, field] = checkSubscription(body)
    if (!x) return json(res, 422, { error: problem, field, newCaptcha: true })
    if (!(await mailCheck(x.email))) return json(res, 422, { error: `${x.email.split('@')[1]} does not seem to receive email. Please check the address.`, field: 'email', newCaptcha: true })
    if (store.signupsToday() >= cfg.perDay * 3) return json(res, 503, { error: `The page is busy right now. Please email ${cfg.to} instead.` })
    if (tooMany(ip)) return json(res, 429, { error: `Too many sign ups from this connection. Please email ${cfg.to} instead.` })
    const status = store.subscribe(x)
    json(res, 200, { ok: true, status })
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://x')
    const ip = req.socket.remoteAddress === '127.0.0.1' || req.socket.remoteAddress === '::1' ? String(req.headers['x-real-ip'] || req.socket.remoteAddress) : req.socket.remoteAddress
    if (url.pathname === '/api/query/start' && req.method === 'GET') return json(res, 200, { token: token() })
    if (url.pathname === '/api/captcha' && req.method === 'GET') return captcha ? json(res, 200, await captcha.make()) : json(res, 503, { error: 'Not available' })
    if (url.pathname === '/api/subscribe' && req.method === 'POST') return subscribe(req, res, ip)
    if (url.pathname !== '/api/query') return json(res, 404, { error: 'Not found' })
    if (req.method !== 'POST') return json(res, 405, { error: 'Not allowed' })
    const body = await readJson(req, res)
    if (!body) return
    // The hidden "website" box is empty for people. Anything filled in it is a bot: answer as if all went well.
    if (body.website) return json(res, 200, { ok: true })
    if (!tokenOk(body.token)) return json(res, 400, { error: 'Please wait a moment and send it again.', retry: true })
    if (tooMany(ip)) return json(res, 429, { error: `Too many queries from this connection. Please email ${cfg.to} instead.` })
    if (store.countToday() >= cfg.perDay) return json(res, 503, { error: `The form is busy right now. Please email ${cfg.to} instead.` })
    const [q, problem] = checkQuery(body)
    if (!q) return json(res, 422, { error: problem })
    const id = store.add(q)
    json(res, 200, { ok: true })
    deliver(store.get(id))
  }

  return {
    handler: (req, res) => handle(req, res).catch((e) => { log.error(e); if (!res.headersSent) json(res, 500, { error: `Something went wrong. Please email ${cfg.to} instead.` }) }),
    retry: async () => { for (const q of store.unsent()) await deliver(q) },
    deliver,
  }
}

// Run as a service: node src/forms.js
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { openQueries } = await import('./queries.js')
  const cfg = formsConfig()
  const store = openQueries(cfg.db)
  let mailer = null
  if (cfg.smtp && cfg.from) {
    const nodemailer = (await import('nodemailer')).default
    mailer = nodemailer.createTransport({ ...cfg.smtp, requireTLS: !cfg.smtp.secure })
  } else console.warn('No SMTP settings: queries are saved and shown in the admin, but not emailed.')
  const sharp = (await import('sharp')).default
  const { createCaptcha } = await import('./captcha.js')
  const captcha = createCaptcha(cfg.key, (svg) => sharp(Buffer.from(svg)).png({ palette: true }).toBuffer())
  const f = createForms(cfg, store, mailer, console, { captcha })
  store.purge()
  setInterval(() => f.retry(), 10 * MIN).unref()
  setInterval(() => store.purge(), 24 * 60 * MIN).unref()
  http.createServer({ requestTimeout: 15_000, headersTimeout: 10_000 }, f.handler).listen(cfg.port, cfg.host, () => console.log(`Query form service on ${cfg.host}:${cfg.port}, emails to ${cfg.to}`))
}
