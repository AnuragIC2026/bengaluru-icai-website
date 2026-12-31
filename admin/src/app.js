// Content admin for the main website. Separate from the event portal: own logins, own database, own server user.
// Staff edit drafts here. Nothing changes on the public site until someone presses Publish.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import express from 'express'
import multer from 'multer'
import qrcode from 'qrcode-generator'
import { DETAILS, GROUPS, MEDIA_NAME, SECTIONS, byKey, check, checkDetails } from './schema.js'
import { exportContent, listItems, loadContent, newId } from './db.js'
import { checkPassword, createLimiter, hashPassword, newSecret, otpauthUrl, passwordProblem, seal, sha, tempPassword, unseal, verifyCode } from './auth.js'
import { savePdf, savePicture, savePptx } from './uploads.js'
import { createPublisher } from './publish.js'
import { KEEP_MONTHS, openQueries } from './queries.js'

const fail = (status, message, extra) => Object.assign(new Error(message), { status, extra })
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
const indiaDay = (ms = Date.now()) => new Date(ms + 5.5 * 3_600_000).toISOString().slice(0, 10)
const MIN = 60_000

export function createApp(cfg, db, log = console) {
  const app = express()
  const pub = createPublisher(cfg)
  const media = path.join(cfg.dataDir, 'media')
  const cookie = cfg.prod ? '__Host-icai_site_admin' : 'icai_site_admin'
  const cookieOpts = { httpOnly: true, secure: cfg.prod, sameSite: 'strict', path: '/' }
  const wrongTries = createLimiter(5, 15 * MIN) // per login
  const ipTries = createLimiter(30, 15 * MIN) // per address
  const builds = createLimiter(30, 10 * MIN)
  const now = () => new Date().toISOString()
  // Queries from the contact page (written by the form service). If the file can't be opened, the screen says so.
  let queries = null, queriesProblem = ''
  if (cfg.queriesDb) {
    try { queries = openQueries(cfg.queriesDb) } catch (e) { queriesProblem = e.message; log.error(`Queries database not available: ${e.message}`) }
  }
  const audit = (req, action, detail = '', who = req.user?.email || '') =>
    db.q('INSERT INTO audit (at, who, ip, action, detail) VALUES (?, ?, ?, ?, ?)').run(now(), who, req.ip || '', action, String(detail).slice(0, 300))

  app.disable('x-powered-by')
  app.set('trust proxy', 'loopback')
  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow',
      'Cross-Origin-Opener-Policy': 'same-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
      ...(cfg.prod ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}),
    })
    next()
  })

  // ---------- files ----------
  // Browsers refuse to open PDFs under these page rules, and a PDF cannot use the admin's login anyway.
  const pdfHeaders = (res, file) => { if (file.endsWith('.pdf')) res.removeHeader('Content-Security-Policy') }
  // Previews run sandboxed under a secret address, so nothing in them can reach the admin or its login.
  app.use('/preview/:token', (req, res, next) => {
    if (!/^\d{17}-[a-f0-9]{32}$/.test(req.params.token)) return res.status(404).send('This preview is gone. Make a new one from the admin.')
    if (req.path === '/' && !req.originalUrl.split('?')[0].endsWith('/')) return res.redirect(302, `/preview/${req.params.token}/`)
    res.set({
      'Content-Security-Policy': `sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; default-src 'none'; script-src ${cfg.adminUrl}; style-src ${cfg.adminUrl} 'unsafe-inline'; img-src ${cfg.adminUrl} data:; font-src ${cfg.adminUrl}; connect-src https:; frame-src https://www.google.com; frame-ancestors 'none'; base-uri ${cfg.adminUrl}`,
      'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store',
    })
    const opts = { index: 'index.html', extensions: ['html'], redirect: false, dotfiles: 'ignore' }
    if (req.path.startsWith('/media/')) {
      req.url = req.url.slice('/media'.length)
      return express.static(media, { ...opts, setHeaders: pdfHeaders })(req, res, next)
    }
    express.static(path.join(pub.previews, req.params.token), opts)(req, res, next)
  })
  app.use('/media', express.static(media, { index: false, redirect: false, dotfiles: 'ignore', maxAge: '30d', immutable: true, setHeaders: pdfHeaders }))
  for (const d of ['img', 'fonts']) app.use(`/${d}`, express.static(path.join(cfg.repo, 'site', d), { index: false, redirect: false, maxAge: '1d' }))
  app.use(express.static(path.join(cfg.repo, 'admin', 'public'), { redirect: false, setHeaders: (res) => res.set('Cache-Control', 'no-cache') }))

  // ---------- login ----------
  const api = express.Router()
  app.use('/api', api)
  const origin = new URL(cfg.adminUrl).origin
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (req.method === 'GET' || req.method === 'HEAD') return next()
    // Blocks forged requests from other websites: they cannot add this header, and the browser tells us where a request began.
    const from = req.get('origin')
    if (req.get('x-requested-with') !== 'fetch' || (from && from !== origin)) return next(fail(403, 'This request was blocked. Reload the page and try again.'))
    next()
  })
  api.use(express.json({ limit: '1mb' }))

  const readCookie = (req) => (req.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${cookie}=`))?.slice(cookie.length + 1) || ''
  const me = (u) => ({ email: u.email, name: u.name, role: u.role, twoStep: !!u.totp, setup: u.must_change ? 'password' : cfg.require2fa && !u.totp ? 'twostep' : '' })
  const signedIn = (req, _res, next) => {
    const key = sha(readCookie(req))
    const s = db.q('SELECT * FROM sessions WHERE token = ?').get(key)
    const t = Date.now()
    const u = s && t - s.created < cfg.sessionHours * 60 * MIN && t - s.seen < cfg.idleMinutes * MIN && db.q('SELECT * FROM users WHERE email = ?').get(s.email)
    if (!u) return next(fail(401, 'Please log in again.'))
    if (t - s.seen > MIN) db.q('UPDATE sessions SET seen = ? WHERE token = ?').run(t, key)
    req.user = u
    req.session = key
    next()
  }
  const ready = (req, _res, next) => (me(req.user).setup ? next(fail(403, 'Finish setting up your login first.')) : next())
  const admin = (req, _res, next) => (req.user.role === 'admin' ? next() : next(fail(403, 'Only an admin can do this.')))

  const newSession = (req, res, email) => {
    const token = crypto.randomBytes(32).toString('base64url')
    db.q('DELETE FROM sessions WHERE created < ?').run(Date.now() - cfg.sessionHours * 60 * MIN)
    db.q('INSERT INTO sessions (token, email, created, seen) VALUES (?, ?, ?, ?)').run(sha(token), email, Date.now(), Date.now())
    res.cookie(cookie, token, { ...cookieOpts, maxAge: cfg.sessionHours * 60 * MIN })
  }

  api.post('/login', wrap(async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 200)
    if (wrongTries.blocked(email) || ipTries.blocked(req.ip)) throw fail(429, 'Too many wrong tries. Please wait 15 minutes.')
    // Counted before the slow password check, so many tries sent at once cannot slip past the limit.
    wrongTries.hit(email)
    ipTries.hit(req.ip)
    const u = db.q('SELECT * FROM users WHERE email = ?').get(email)
    if (!(await checkPassword(String(req.body?.password || '').slice(0, 200), u?.password))) {
      audit(req, 'Login failed', '', email)
      throw fail(401, 'Email or password is wrong.')
    }
    if (u.totp) {
      if (!req.body.code) {
        // Only this try is forgiven. Earlier wrong codes still count, so codes cannot be guessed endlessly.
        wrongTries.undo(email)
        ipTries.undo(req.ip)
        return res.json({ needCode: true })
      }
      const step = verifyCode(unseal(u.totp, cfg.dataKey), req.body.code)
      const used = step ? db.q('UPDATE users SET totp_step = ? WHERE email = ? AND totp_step < ?').run(step, email, step).changes : 0
      if (!used) {
        audit(req, 'Login failed', 'wrong two-step code', email)
        throw fail(401, 'That code is wrong or already used. Wait for the next one.')
      }
    }
    wrongTries.clear(email)
    ipTries.clear(req.ip)
    db.q('UPDATE users SET last_login = ? WHERE email = ?').run(now(), email)
    newSession(req, res, email)
    audit(req, 'Logged in', '', email)
    res.json({ user: me(u) })
  }))

  api.post('/logout', signedIn, (req, res) => {
    db.q('DELETE FROM sessions WHERE token = ?').run(req.session)
    res.clearCookie(cookie, cookieOpts)
    audit(req, 'Logged out')
    res.json({ ok: true })
  })

  api.use(signedIn)
  api.get('/me', (req, res) => res.json(me(req.user)))

  api.post('/password', wrap(async (req, res) => {
    const { email } = req.user
    if (wrongTries.blocked(email)) throw fail(429, 'Too many wrong tries. Please wait 15 minutes.')
    wrongTries.hit(email)
    if (!(await checkPassword(String(req.body?.old || '').slice(0, 200), req.user.password))) throw fail(400, 'The current password is wrong.')
    wrongTries.clear(email)
    const pw = String(req.body?.password || '')
    const problem = passwordProblem(pw, email) || (pw === req.body.old ? 'Choose a new password, not the old one.' : '')
    if (problem) throw fail(400, problem)
    db.q('UPDATE users SET password = ?, must_change = 0 WHERE email = ?').run(await hashPassword(pw), email)
    // Signs out every other device.
    db.q('DELETE FROM sessions WHERE email = ?').run(email)
    newSession(req, res, email)
    audit(req, 'Changed own password')
    res.json(me(db.q('SELECT * FROM users WHERE email = ?').get(email)))
  }))

  // The key stays here until a code proves the app has it.
  const pendingKeys = new Map()
  api.post('/twostep/start', (req, res) => {
    if (req.user.must_change) throw fail(403, 'Choose your own password first.')
    if (req.user.totp) throw fail(400, 'Two-step login is already on. An admin can reset it.')
    const secret = newSecret()
    pendingKeys.set(req.session, secret)
    if (pendingKeys.size > 200) pendingKeys.delete(pendingKeys.keys().next().value)
    const qr = qrcode(0, 'M')
    qr.addData(otpauthUrl(secret, req.user.email))
    qr.make()
    const n = qr.getModuleCount()
    res.json({ key: secret.match(/.{4}/g).join(' '), qr: Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => (qr.isDark(r, c) ? 1 : 0)).join('')) })
  })
  api.post('/twostep/confirm', (req, res) => {
    const secret = pendingKeys.get(req.session)
    if (req.user.totp || !secret) throw fail(400, 'Start again.')
    const step = verifyCode(secret, req.body?.code)
    if (!step) throw fail(400, 'That code is wrong. Check the time on your phone and try the next code.')
    db.q('UPDATE users SET totp = ?, totp_step = ? WHERE email = ?').run(seal(secret, cfg.dataKey), step, req.user.email)
    pendingKeys.delete(req.session)
    audit(req, 'Turned on two-step login')
    res.json(me(db.q('SELECT * FROM users WHERE email = ?').get(req.user.email)))
  })

  api.use(ready)

  // ---------- content ----------
  const seed = JSON.parse(fs.readFileSync(path.join(cfg.repo, 'data', 'content.json'), 'utf8'))
  // Brings any saved content into today's shape, so old versions still build after the fields change.
  const shape = (content) => Object.fromEntries(SECTIONS.map((s) => {
    const d = content?.[s.key] ?? seed[s.key]
    return [s.key, s.kind === 'list' ? d.map((x) => check(s, x).value) : check(s, d).value]
  }))
  const drafts = () => shape(exportContent(db))
  // Search details of uploaded files, for the pages: { 'media/name.pdf': { title, summary, keywords, alt } }
  const fileDetails = () => Object.fromEntries(db.q("SELECT name, title, summary, keywords, alt FROM files WHERE title || summary || keywords || alt != '' ORDER BY name").all()
    .map((r) => [`media/${r.name}`, Object.fromEntries(Object.keys(DETAILS).map((k) => [k, r[k]]).filter(([, v]) => v))]))
  const forBuild = () => ({ ...drafts(), files: fileDetails() })
  const live = () => db.q('SELECT * FROM releases ORDER BY id DESC LIMIT 1').get()
  const liveContent = () => {
    const c = JSON.parse(live().content)
    return { ...shape(c), files: c.files ?? {} }
  }
  const changed = () => {
    const a = drafts()
    const old = JSON.parse(live().content)
    const b = shape(old)
    const list = SECTIONS.filter((s) => JSON.stringify(a[s.key]) !== JSON.stringify(b[s.key])).map((s) => {
      const last = db.q('SELECT updated_at, updated_by FROM items WHERE section = ? ORDER BY updated_at DESC LIMIT 1').get(s.key)
      return { key: s.key, label: s.label, at: last?.updated_at || '', by: last?.updated_by || '' }
    })
    if (JSON.stringify(fileDetails()) !== JSON.stringify(old.files ?? {})) {
      const last = db.q("SELECT details_at, details_by FROM files WHERE details_at != '' ORDER BY details_at DESC LIMIT 1").get()
      list.push({ key: 'files', label: 'Search details of files', at: last?.details_at || '', by: last?.details_by || '' })
    }
    return list
  }
  const releaseList = (n) => db.q('SELECT id, at, who, note FROM releases ORDER BY id DESC LIMIT ?').all(n)

  const section = (req) => {
    const s = Object.hasOwn(byKey, req.params.key) ? byKey[req.params.key] : null
    if (!s) throw fail(404, 'No such screen.')
    return s
  }
  const valid = (s, body) => {
    const { value, errs } = check(s, body)
    if (Object.keys(errs).length) throw fail(400, 'Some boxes need fixing.', { fields: errs })
    return value
  }
  const nameOf = (s, d) => (s.title ? `${s.label}: ${d[s.title]}` : s.label)
  const one = (s, id) => {
    const r = db.q('SELECT * FROM items WHERE id = ? AND section = ?').get(id, s.key)
    if (!r) throw fail(404, 'This was removed by someone else.')
    return r
  }

  api.get('/schema', (_req, res) => res.json({ groups: GROUPS, sections: SECTIONS, siteUrl: cfg.siteUrl, maxPdfMb: cfg.maxPdfMb, maxPictureMb: cfg.maxPictureMb }))
  api.get('/overview', (_req, res) => {
    const counts = Object.fromEntries(db.q('SELECT section, COUNT(*) AS n FROM items GROUP BY section').all().map((r) => [r.section, r.n]))
    res.json({ counts, changed: changed(), releases: releaseList(5) })
  })
  api.get('/s/:key', (req, res) => res.json(listItems(db, section(req).key)))

  api.post('/s/:key', (req, res) => {
    const s = section(req)
    if (s.kind !== 'list') throw fail(400, 'Nothing can be added here.')
    const d = valid(s, req.body)
    const id = newId()
    // New items go to the top.
    db.q('INSERT INTO items (id, section, pos, data, updated_at, updated_by) VALUES (?, ?, (SELECT COALESCE(MIN(pos), 1) - 1 FROM items WHERE section = ?), ?, ?, ?)').run(id, s.key, s.key, JSON.stringify(d), now(), req.user.email)
    audit(req, 'Added', nameOf(s, d))
    res.status(201).json({ id })
  })
  api.put('/s/:key/order', (req, res) => {
    const s = section(req)
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : []
    const have = listItems(db, s.key).map((x) => x.id)
    if (s.kind !== 'list' || ids.length !== have.length || new Set(ids).size !== ids.length || !have.every((x) => ids.includes(x))) throw fail(409, 'Someone else changed this list. Reload and try again.')
    db.tx(() => ids.forEach((id, i) => db.q('UPDATE items SET pos = ? WHERE id = ?').run(i + 1, id)))
    audit(req, 'Changed the order', s.label)
    res.json({ ok: true })
  })
  api.put('/s/:key/:id', (req, res) => {
    const s = section(req)
    one(s, req.params.id)
    const d = valid(s, req.body?.data)
    const r = db.q('UPDATE items SET data = ?, version = version + 1, updated_at = ?, updated_by = ? WHERE id = ? AND version = ?').run(JSON.stringify(d), now(), req.user.email, req.params.id, Number(req.body?.version) || 0)
    if (!r.changes) throw fail(409, 'Someone else saved this while you were editing. Copy your text, reload the page and add it again.')
    audit(req, 'Edited', nameOf(s, d))
    res.json({ ok: true })
  })
  api.delete('/s/:key/:id', (req, res) => {
    const s = section(req)
    const r = one(s, req.params.id)
    if (s.kind !== 'list') throw fail(400, 'This cannot be removed.')
    db.q('DELETE FROM items WHERE id = ?').run(r.id)
    audit(req, 'Removed', nameOf(s, JSON.parse(r.data)))
    res.json({ ok: true })
  })

  // ---------- uploads ----------
  // The file, plus its optional search details: title, summary, keywords, alt and a readable file name (slug)
  const upload = (mb) => multer({ dest: path.join(cfg.dataDir, 'tmp'), limits: { fileSize: mb * 2 ** 20, files: 1, fields: 5, fieldSize: 2000, parts: 6 } }).single('file')
  const receive = (kind, mb, save) => [upload(mb), wrap(async (req, res) => {
    if (!req.file) throw fail(400, 'Choose a file.')
    try {
      const { value, errs } = checkDetails(req.body)
      if (Object.keys(errs).length) throw fail(400, 'Some boxes need fixing.', { fields: errs })
      const details = { ...value, slug: String(req.body?.slug || value.title || '').slice(0, 200) } // no file name given: made from the title
      const r = await save(req, details)
      const has = Object.values(value).some(Boolean)
      db.q('INSERT INTO files (name, original, kind, bytes, before, at, who, title, summary, keywords, alt, details_at, details_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(r.name, String(req.file.originalname).slice(0, 200), kind, r.bytes, r.before || r.bytes, now(), req.user.email, value.title, value.summary, value.keywords, value.alt, has ? now() : '', has ? req.user.email : '')
      audit(req, `Uploaded a ${kind}`, req.file.originalname)
      res.status(201).json({ ...r, details: value })
    } finally {
      fs.rm(req.file.path, { force: true }, () => {})
    }
  })]
  const docOpts = (details) => ({ clamscan: cfg.clamscan, optimizer: cfg.optimizer, tool: cfg.fileTool, details })
  api.post('/upload/picture', ...receive('picture', cfg.maxPictureMb, (req, d) => savePicture(req.file.path, media, Math.min(1600, Math.max(320, Number(req.query.size) || 1400)), d)))
  api.post('/upload/pdf', ...receive('PDF', cfg.maxPdfMb, (req, d) => savePdf(req.file.path, media, docOpts(d))))
  api.post('/upload/pptx', ...receive('PowerPoint', cfg.maxPdfMb, (req, d) => savePptx(req.file.path, media, docOpts(d))))

  // Search details can be changed later. The pages follow at the next publish; what was written into the
  // file at upload stays, because browsers keep uploaded files for 30 days.
  const fileRow = (req) => {
    const name = String(req.params.name)
    const r = MEDIA_NAME.test(name) && db.q('SELECT * FROM files WHERE name = ?').get(name)
    if (!r) throw fail(404, 'That file is not in the list of uploads.')
    return r
  }
  const fileOut = (r) => ({ name: r.name, kind: r.kind, original: r.original, bytes: r.bytes, before: r.before, at: r.at, title: r.title, summary: r.summary, keywords: r.keywords, alt: r.alt })
  api.get('/files/:name', (req, res) => res.json(fileOut(fileRow(req))))
  api.put('/files/:name', (req, res) => {
    const r = fileRow(req)
    const { value, errs } = checkDetails(req.body)
    if (Object.keys(errs).length) throw fail(400, 'Some boxes need fixing.', { fields: errs })
    db.q('UPDATE files SET title = ?, summary = ?, keywords = ?, alt = ?, details_at = ?, details_by = ? WHERE name = ?').run(value.title, value.summary, value.keywords, value.alt, now(), req.user.email, r.name)
    audit(req, 'Changed search details', r.original)
    res.json(fileOut(db.q('SELECT * FROM files WHERE name = ?').get(r.name)))
  })

  // ---------- publish ----------
  let lastBuildDay = indiaDay()
  const goLive = async (content) => {
    await pub.publish(content)
    lastBuildDay = indiaDay()
  }
  const limitBuilds = (req, _res, next) => {
    if (builds.blocked(req.user.email)) return next(fail(429, 'That is a lot of builds. Please wait 10 minutes.'))
    builds.hit(req.user.email)
    next()
  }
  api.post('/preview', limitBuilds, wrap(async (_req, res) => res.json({ url: `/preview/${await pub.preview(forBuild())}/` })))
  api.post('/publish', limitBuilds, wrap(async (req, res) => {
    const what = changed().map((c) => c.label)
    if (!what.length) throw fail(400, 'There is nothing new to publish.')
    const content = forBuild()
    await goLive(content)
    db.q('INSERT INTO releases (at, who, note, content) VALUES (?, ?, ?, ?)').run(now(), req.user.email, what.join(', ').slice(0, 300), JSON.stringify(content))
    db.q('DELETE FROM releases WHERE id NOT IN (SELECT id FROM releases ORDER BY id DESC LIMIT 60)').run()
    audit(req, 'Published', what.join(', '))
    res.json({ ok: true })
  }))
  api.get('/releases', (_req, res) => res.json(releaseList(60)))
  // Loads an older version back into the drafts. It goes live only when someone publishes it.
  api.post('/releases/:id/restore', (req, res) => {
    const r = db.q('SELECT * FROM releases WHERE id = ?').get(Number(req.params.id) || 0)
    if (!r) throw fail(404, 'That version is no longer kept.')
    loadContent(db, shape(JSON.parse(r.content)), req.user.email)
    audit(req, 'Brought back a version', r.at)
    res.json({ ok: true })
  })

  // ---------- queries from the contact page ----------
  const needQueries = (_req, _res, next) => (queries ? next() : next(fail(503, `The queries list is not available on this server.${queriesProblem ? ` ${queriesProblem}` : ''}`)))
  api.get('/queries', needQueries, (_req, res) => res.json({ keepMonths: KEEP_MONTHS, list: queries.list().map((q) => ({ id: q.id, at: q.at, name: q.name, email: q.email, mobile: q.mobile, topic: q.topic, message: q.message, emailed: !!q.emailed_at, answeredAt: q.answered_at, answeredBy: q.answered_by })) }))
  api.post('/queries/:id', needQueries, (req, res) => {
    const done = req.body?.answered !== false
    if (!queries.answer(req.params.id, req.user.name, done)) throw fail(404, 'That query is not there any more.')
    audit(req, done ? 'Marked a query answered' : 'Marked a query not answered', req.params.id)
    res.json({ ok: true })
  })
  api.delete('/queries/:id', needQueries, admin, (req, res) => {
    if (!queries.remove(req.params.id)) throw fail(404, 'That query is not there any more.')
    audit(req, 'Deleted a query', req.params.id)
    res.json({ ok: true })
  })

  // ---------- members subscribed to branch updates (the e-subscription page) ----------
  const subRow = (x) => ({ membershipNo: x.membership_no, surname: x.surname, firstName: x.first_name, middleName: x.middle_name, address: x.address, city: x.city, mobile: x.mobile, email: x.email, emailUpdates: !!x.email_updates, signedUp: x.created_at, updated: x.updated_at })
  api.get('/subscribers', needQueries, (_req, res) => res.json({ list: queries.subscribers().map(subRow) }))
  // A spreadsheet of everyone, for sending updates. Opens in Excel (UTF-8 with BOM so names in any language show right).
  api.get('/subscribers.csv', needQueries, (req, res) => {
    const cell = (v) => { const t = String(v ?? ''); return /^[=+\-@\t\r]/.test(t) ? `"'${t.replace(/"/g, '""')}"` : `"${t.replace(/"/g, '""')}"` }
    const head = ['Membership No.', 'Surname', 'First name', 'Middle name', 'Professional address', 'City', 'Mobile', 'Email', 'Updates via email', 'Signed up', 'Last updated']
    const rows = queries.subscribers().map(subRow).map((x) => [x.membershipNo, x.surname, x.firstName, x.middleName, x.address, x.city, x.mobile.replace(/^\+91 /, ''), x.email, x.emailUpdates ? 'Yes' : 'No', x.signedUp.slice(0, 10), x.updated.slice(0, 10)])
    audit(req, 'Downloaded the subscribers list', `${rows.length} members`)
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="branch-updates-subscribers-${new Date().toISOString().slice(0, 10)}.csv"`, 'Cache-Control': 'no-store' })
    res.send('\uFEFF' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n')
  })
  api.delete('/subscribers/:no', needQueries, admin, (req, res) => {
    if (!queries.unsubscribe(req.params.no)) throw fail(404, 'That member is not on the list any more.')
    audit(req, 'Removed a member from branch updates', req.params.no)
    res.json({ ok: true })
  })

  // ---------- admin only ----------
  api.get('/activity', admin, (_req, res) => res.json(db.q('SELECT at, who, ip, action, detail FROM audit ORDER BY id DESC LIMIT 400').all()))
  api.get('/users', admin, (_req, res) => res.json(db.q('SELECT email, name, role, must_change, totp IS NOT NULL AS twoStep, last_login FROM users ORDER BY name').all()))
  api.post('/users', admin, wrap(async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase()
    const name = String(req.body?.name || '').replace(/\s+/g, ' ').trim().slice(0, 100)
    const role = req.body?.role
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200 || !name || !['admin', 'editor'].includes(role)) throw fail(400, 'Fill in the name, a valid email and the role.')
    const password = tempPassword()
    const r = db.q('INSERT OR IGNORE INTO users (email, name, role, password) VALUES (?, ?, ?, ?)').run(email, name, role, await hashPassword(password))
    if (!r.changes) throw fail(400, 'That email already has a login.')
    audit(req, 'Added a login', `${email} (${role})`)
    res.status(201).json({ password })
  }))
  const other = (req) => {
    const email = String(req.params.email).toLowerCase()
    if (email === req.user.email) throw fail(400, 'Ask another admin to do this for your own login.')
    if (!db.q('SELECT 1 FROM users WHERE email = ?').get(email)) throw fail(404, 'No such login.')
    return email
  }
  api.post('/users/:email/reset', admin, wrap(async (req, res) => {
    const email = other(req)
    const password = tempPassword()
    db.q('UPDATE users SET password = ?, must_change = 1, totp = NULL, totp_step = 0 WHERE email = ?').run(await hashPassword(password), email)
    db.q('DELETE FROM sessions WHERE email = ?').run(email)
    audit(req, 'Reset a login', email)
    res.json({ password })
  }))
  api.delete('/users/:email', admin, (req, res) => {
    const email = other(req)
    db.q('DELETE FROM users WHERE email = ?').run(email)
    audit(req, 'Removed a login', email)
    res.json({ ok: true })
  })

  api.use((_req, _res, next) => next(fail(404, 'Not found.')))
  app.use((_req, res) => res.status(404).type('text').send('Not found'))
  app.use((err, _req, res, _next) => {
    let { status, message } = err
    if (err.code === 'LIMIT_FILE_SIZE') [status, message] = [413, 'That file is too big.']
    else if (err instanceof multer.MulterError) [status, message] = [400, 'The upload did not work. Try again.']
    else if (err.type === 'entity.too.large') [status, message] = [413, 'That is too much text for one save.']
    else if (err.type?.startsWith('entity.') || err instanceof SyntaxError || err instanceof URIError) [status, message] = [400, 'That request could not be read.']
    if (!status || status >= 500) log.error(err.cause || err)
    if (!status) [status, message] = [500, 'Something went wrong. Please try again.']
    res.status(status).json({ error: message, ...err.extra })
  })

  // Rebuilds the live version when a new day starts (ended notices and past events come off) or when the portal's
  // events changed, so Google sees the current list. Drafts are never published by this.
  app.locals.freshen = async () => {
    const changed = await pub.refreshEvents()
    if (!changed && indiaDay() === lastBuildDay) return false
    lastBuildDay = '' // a failed build is tried again next time
    await goLive(liveContent())
    return true
  }

  // First start: fills the drafts from data/content.json. Every start: rebuilds the live version, which picks up design changes.
  app.locals.start = async () => {
    const missing = SECTIONS.filter((s) => !db.q('SELECT 1 FROM items WHERE section = ? LIMIT 1').get(s.key))
    const first = !live()
    if (first) {
      loadContent(db, shape(seed), 'setup')
      db.q('INSERT INTO releases (at, who, note, content) VALUES (?, ?, ?, ?)').run(now(), 'setup', 'First version', JSON.stringify(shape(seed)))
    } else {
      const add = missing.filter((s) => s.kind === 'single')
      if (add.length) loadContent(db, Object.fromEntries(add.map((s) => [s.key, shape(seed)[s.key]])), 'setup')
    }
    await pub.refreshEvents()
    try {
      await goLive(liveContent())
    } catch (e) {
      log.error('The live site could not be rebuilt, the last version stays up.', e.cause || e)
      if (!(await pub.isLive())) throw e
    }
    setInterval(() => app.locals.freshen().catch((e) => log.error(e.cause || e)), 10 * MIN).unref()
  }
  app.locals.setLastBuildDay = (d) => { lastBuildDay = d }
  return app
}
