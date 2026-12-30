// Demo of the website admin for the GitHub Pages test site. It uses the real screens (admin/public) and the real
// checks (admin/src/schema.js), but this file answers in place of the server. Everything stays in the visitor's
// browser and starts again on reload. It is never part of the live server.
import { GROUPS, SECTIONS, byKey, check } from './admin-schema.js'

const content = await (await fetch('admin-demo.json')).json()
const ago = (minutes) => new Date(Date.now() - minutes * 60000).toISOString()
const HOUR = 60
const DAY = 24 * HOUR
const ME = { email: 'asha@example.com', name: 'Asha Rao', role: 'admin', twoStep: true, setup: '' }
let signedIn = false
let n = 0

// ---------- sample data ----------
Object.assign(content.pResults, {
  show: true, title: 'Sample batch', held: 'Sample results for the demo',
  rows: [42, 38, 31, 45, 36].map((marks, i) => ({ reg: `SAMPLE00${i + 1}`, name: `Sample Student ${i + 1}`, marks })),
})
content.pIttExam.schedule = [
  { date: 'Sample date 1', batch: 'Batch A', module: '10 am', exam: '11 am to 12 pm', marks: '100' },
  { date: 'Sample date 2', batch: 'Batch B', module: '2 pm', exam: '3 pm to 4 pm', marks: '100' },
]
let users = [
  { email: ME.email, name: ME.name, role: 'admin', twoStep: 1, last_login: ago(2) },
  { email: 'ravi@example.com', name: 'Ravi Kumar', role: 'editor', twoStep: 1, last_login: ago(DAY) },
  { email: 'meena@example.com', name: 'Meena Iyer', role: 'editor', twoStep: 0, last_login: null },
]
const log = [
  [3 * HOUR, 'ravi@example.com', 'Added', 'Notices: Sample notice: office closed on a public holiday'],
  [DAY, 'asha@example.com', 'Published', 'Gallery, Branch newsletters'],
  [DAY + 20, 'ravi@example.com', 'Uploaded a PDF', 'Newsletter November 2026.pdf'],
  [DAY + 30, 'ravi@example.com', 'Logged in', ''],
  [4 * DAY, 'asha@example.com', 'Published', "Chairperson's message"],
  [4 * DAY + 15, 'asha@example.com', 'Edited', "Chairperson's message"],
  [9 * DAY, 'asha@example.com', 'Added a login', 'meena@example.com (editor)'],
].map(([m, who, action, detail]) => ({ at: ago(m), who, ip: '203.0.113.10', action, detail }))
const note = (action, detail = '') => log.unshift({ at: ago(0), who: ME.email, ip: '203.0.113.10', action, detail })

// ---------- content ----------
const items = {}
const wrap = (d, at, by) => ({ data: d, id: `d${++n}`, version: 1, updatedAt: at, updatedBy: by })
function load(c, at, by) {
  for (const s of SECTIONS) items[s.key] = (s.kind === 'list' ? c[s.key] : [c[s.key]]).map((d) => wrap(check(s, d).value, at, by))
}
const snapshot = () => JSON.stringify(Object.fromEntries(SECTIONS.map((s) => [s.key, s.kind === 'list' ? items[s.key].map((x) => x.data) : items[s.key][0].data])))
load(content, ago(DAY), 'ravi@example.com')
let releases = [[DAY, ME.email, 'Gallery, Branch newsletters'], [4 * DAY, ME.email, "Chairperson's message"], [9 * DAY, 'setup', 'First version']]
  .map(([m, who, text], i) => ({ id: 3 - i, at: ago(m), who, note: text, content: snapshot() }))
// One change is left waiting, so there is something to publish.
items.notices.unshift(wrap(check(byKey.notices, { title: 'Sample notice: office closed on a public holiday', text: 'This one is saved but not published yet', link: 'contact.html', isNew: true }).value, ago(3 * HOUR), 'ravi@example.com'))

const changed = () => {
  const live = JSON.parse(releases[0].content)
  const now = JSON.parse(snapshot())
  return SECTIONS.filter((s) => JSON.stringify(live[s.key]) !== JSON.stringify(now[s.key])).map((s) => {
    const last = [...items[s.key]].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0]
    return { key: s.key, label: s.label, at: last?.updatedAt || ago(0), by: last?.updatedBy || ME.email }
  })
}
const fail = (status, error, more) => { throw Object.assign(new Error(error), { reply: [status, { error, ...more }] }) }
const valid = (s, d) => {
  const { value, errs } = check(s, d)
  if (Object.keys(errs).length) fail(400, 'Some boxes need fixing.', { fields: errs })
  return value
}
const nameOf = (s, d) => (s.title ? `${s.label}: ${d[s.title]}` : s.label)
const site = new URL('.', location.href).href

// ---------- uploads: kept in this tab only ----------
const media = new Map()
const fileName = (ext) => `media/${Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')}.${ext}`
async function upload(kind, file) {
  if (kind === 'pdf') {
    if ((await file.slice(0, 5).text()) !== '%PDF-') fail(400, 'That is not a complete PDF file. Save it as a PDF and try again.')
    return { link: fileName('pdf') }
  }
  let bmp
  try { bmp = await createImageBitmap(file) } catch { fail(400, 'That file could not be read as a picture. Use a JPG, PNG or WebP file.') }
  const src = fileName('webp')
  media.set(src, URL.createObjectURL(file))
  return { image: { src, w: bmp.width, h: bmp.height } }
}

// Sample queries from the contact page. Made up, for the demo only.
let queries = [
  { id: 'q1', at: ago(40), name: 'Ravi Kumar', email: 'ravi.k@example.com', mobile: '98450 11223', topic: 'Students and courses', message: 'My ITT certificate shows the wrong spelling of my name.\nWhom should I write to, and how long does a correction take?', emailed: true, answeredAt: null, answeredBy: null },
  { id: 'q2', at: ago(300), name: 'Kavya N', email: 'kavya.n@example.com', mobile: '', topic: 'Membership', message: 'How do I transfer my membership to the Bengaluru branch?', emailed: true, answeredAt: null, answeredBy: null },
  { id: 'q3', at: ago(1500), name: 'Meera S', email: 'meera@example.com', mobile: '', topic: 'Payments and refunds', message: 'I paid twice for the seminar on 30 December. Please refund one payment.', emailed: true, answeredAt: ago(1300), answeredBy: 'Asha Rao' },
]

// Sample sign ups from the UPDATES e-subscription page. Made up, for the demo only.
let subscribers = [
  { membershipNo: '212345', surname: 'Rao', firstName: 'Asha', middleName: '', address: '12, 3rd Cross, Jayanagar 4th Block', city: 'Bengaluru', mobile: '+91 98450 12345', email: 'asha.rao@example.com', emailUpdates: true, signedUp: ago(90), updated: ago(90) },
  { membershipNo: '254321', surname: 'Kumar', firstName: 'Ravi', middleName: 'S', address: '4th Floor, Brigade Towers, Brigade Road', city: 'Bengaluru', mobile: '+91 70123 45678', email: 'ravi.kumar@example.com', emailUpdates: true, signedUp: ago(800), updated: ago(200) },
  { membershipNo: '238877', surname: 'Hegde', firstName: 'Kavya', middleName: '', address: '22, 1st Main, Malleshwaram', city: 'Bengaluru', mobile: '+91 99001 22334', email: 'kavya.h@example.com', emailUpdates: false, signedUp: ago(2600), updated: ago(2600) },
]

// ---------- the pretend server ----------
async function answer(method, path, body) {
  const [a, b, c] = path.split('?')[0].split('/').filter(Boolean).map(decodeURIComponent)
  const on = `${method} ${a}`
  if (on === 'POST login') { signedIn = true; return { user: ME } }
  if (!signedIn) fail(401, 'Please log in again.')
  switch (on) {
    case 'GET me': return ME
    case 'POST logout': signedIn = false; return { ok: true }
    case 'POST password': return fail(400, 'Passwords are switched off in the demo.')
    case 'GET schema': return { groups: GROUPS, sections: SECTIONS, siteUrl: site, maxPdfMb: 50, maxPictureMb: 15 }
    case 'GET overview': return { counts: {}, changed: changed(), releases: releases.slice(0, 5) }
    case 'GET activity': return log
    case 'GET releases': return releases
    case 'POST preview': return { url: site }
    case 'POST publish': {
      const what = changed().map((x) => x.label).join(', ')
      if (!what) fail(400, 'There is nothing new to publish.')
      releases = [{ id: releases[0].id + 1, at: ago(0), who: ME.email, note: what, content: snapshot() }, ...releases]
      note('Published', what)
      return { ok: true }
    }
    case 'POST releases': {
      const r = releases.find((x) => x.id === Number(b))
      load(JSON.parse(r.content), ago(0), ME.email)
      note('Brought back a version', r.at)
      return { ok: true }
    }
    case 'POST upload': note(b === 'pdf' ? 'Uploaded a PDF' : 'Uploaded a picture', body.get('file').name); return upload(b, body.get('file'))
    case 'GET queries': return { keepMonths: 12, list: queries }
    case 'POST queries': {
      const q = queries.find((x) => x.id === b)
      q.answeredAt = body.answered === false ? null : ago(0)
      q.answeredBy = body.answered === false ? null : ME.name
      note(body.answered === false ? 'Marked a query not answered' : 'Marked a query answered', b)
      return { ok: true }
    }
    case 'DELETE queries': queries = queries.filter((x) => x.id !== b); note('Deleted a query', b); return { ok: true }
    case 'GET subscribers': return { list: subscribers }
    case 'GET subscribers.csv': {
      note('Downloaded the subscribers list', `${subscribers.length} members`)
      const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
      const rows = [['Membership No.', 'Surname', 'First name', 'Middle name', 'Professional address', 'City', 'Mobile', 'Email', 'Updates via email'], ...subscribers.map((x) => [x.membershipNo, x.surname, x.firstName, x.middleName, x.address, x.city, x.mobile.replace(/^\+91 /, ''), x.email, x.emailUpdates ? 'Yes' : 'No'])]
      return { raw: '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n', type: 'text/csv; charset=utf-8', file: 'branch-updates-subscribers-demo.csv' }
    }
    case 'DELETE subscribers': subscribers = subscribers.filter((x) => x.membershipNo !== b); note('Removed a member from branch updates', b); return { ok: true }
    case 'GET users': return users
    case 'POST users':
      if (c) { users.find((u) => u.email === b).twoStep = 0; note('Reset a login', b); return { password: 'demo-only-not-real' } }
      if (users.some((u) => u.email === body.email.toLowerCase())) fail(400, 'That email already has a login.')
      users = [...users, { ...body, email: body.email.toLowerCase(), twoStep: 0, last_login: null }]
      note('Added a login', `${body.email} (${body.role})`)
      return { password: 'demo-only-not-real' }
    case 'DELETE users': users = users.filter((u) => u.email !== b); note('Removed a login', b); return { ok: true }
  }
  const s = a === 's' && byKey[b]
  if (!s) fail(404, 'This is not part of the demo.')
  const list = items[b]
  if (method === 'GET') return list.map((x) => ({ ...structuredClone(x.data), id: x.id, version: x.version, updatedAt: x.updatedAt, updatedBy: x.updatedBy }))
  if (method === 'POST') {
    const d = valid(s, body)
    list.unshift(wrap(d, ago(0), ME.email))
    note('Added', nameOf(s, d))
    return { id: list[0].id }
  }
  if (c === 'order') {
    items[b] = body.ids.map((id) => list.find((x) => x.id === id))
    note('Changed the order', s.label)
    return { ok: true }
  }
  const x = s.kind === 'single' ? list[0] : list.find((y) => y.id === c)
  if (!x) fail(404, 'This was removed by someone else.')
  if (method === 'DELETE') {
    items[b] = list.filter((y) => y !== x)
    note('Removed', nameOf(s, x.data))
  } else {
    Object.assign(x, { data: valid(s, body.data), version: x.version + 1, updatedAt: ago(0), updatedBy: ME.email })
    note('Edited', nameOf(s, x.data))
  }
  return { ok: true }
}
const realFetch = window.fetch.bind(window)
window.fetch = async (url, opts = {}) => {
  if (typeof url !== 'string' || !url.startsWith('/api/')) return realFetch(url, opts)
  let status = 200
  let data
  try {
    data = await answer(opts.method || 'GET', url.slice(4), typeof opts.body === 'string' ? JSON.parse(opts.body) : opts.body)
  } catch (e) {
    [status, data] = e.reply || [500, { error: 'The demo could not do that. Reload the page to start again.' }]
    if (!e.reply) console.error(e)
  }
  if (data && data.raw) return new Response(data.raw, { status, headers: { 'content-type': data.type, 'content-disposition': `attachment; filename="${data.file}"` } })
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
}

// ---------- page touches ----------
const fix = () => {
  for (const i of document.querySelectorAll('img[src^="media/"]')) if (media.has(i.getAttribute('src'))) i.src = media.get(i.getAttribute('src'))
  const email = document.getElementById('g-email')
  if (email && !email.readOnly) {
    const pass = document.getElementById('g-pass')
    email.value = ME.email
    pass.value = 'demo-only'
    // Locked, so nobody types a real password into a demo.
    for (const i of [email, pass]) { i.readOnly = true; i.autocomplete = 'off' }
    email.form.querySelector('p').textContent = 'Demo. The login is filled in, just press Log in.'
  }
}
new MutationObserver(fix).observe(document.body, { childList: true, subtree: true })
await import('./admin-app.js')
