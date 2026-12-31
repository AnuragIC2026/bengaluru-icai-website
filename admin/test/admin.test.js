import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { loadConfig } from '../src/config.js'
import { openDb } from '../src/db.js'
import { codeAt, hashPassword } from '../src/auth.js'
import { SECTIONS, check } from '../src/schema.js'
import { createApp } from '../src/app.js'
import { openQueries } from '../src/queries.js'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'icai-site-'))
for (const d of ['media', 'releases', 'previews', 'tmp']) fs.mkdirSync(path.join(dir, d))
let base, server, db, app
const PW = 'Orchid-Lantern-4821'
const quiet = { error() {} }

function client() {
  let cookie = ''
  return async (method, url, body, headers = {}) => {
    const form = body instanceof FormData
    const r = await fetch(base + url, { method, redirect: 'manual', headers: { 'x-requested-with': 'fetch', cookie, ...(body && !form ? { 'content-type': 'application/json' } : {}), ...headers }, body: form ? body : body && JSON.stringify(body) })
    const set = r.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0]
    const text = await r.text()
    let json = null
    try { json = JSON.parse(text) } catch { /* not json */ }
    return { status: r.status, json, text, headers: r.headers }
  }
}
const login = async (email) => {
  const c = client()
  assert.equal((await c('POST', '/api/login', { email, password: PW })).status, 200)
  return c
}
// Stands in for the event portal.
let portalEvents = null
let portal
const fakePortal = () => new Promise((ok) => {
  portal = http.createServer((_q, r) => { r.statusCode = portalEvents ? 200 : 500; r.end(JSON.stringify(portalEvents)) }).listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${portal.address().port}`))
})
const livePage = (f) => fs.readFileSync(path.join(dir, 'current', f), 'utf8')
const addUser = async (email, role, must = 0) => db.q('INSERT INTO users (email, name, role, password, must_change) VALUES (?, ?, ?, ?, ?)').run(email, email, role, await hashPassword(PW), must)

before(async () => {
  const cfg = loadConfig({ DATA_DIR: dir, PORT: '0', ADMIN_URL: 'http://admin.test', PORTAL_API: await fakePortal() })
  db = openDb(path.join(dir, 'site.db'))
  app = createApp(cfg, db, quiet)
  await app.locals.start()
  await new Promise((ok) => { server = app.listen(0, '127.0.0.1', ok) })
  base = `http://127.0.0.1:${server.address().port}`
  await addUser('boss@example.com', 'admin')
  await addUser('editor@example.com', 'editor')
})
after(() => { server.close(); portal.close(); db.close(); fs.rmSync(dir, { recursive: true, force: true }) })

test('starting content passes its own checks', () => {
  const seed = JSON.parse(fs.readFileSync(new URL('../../data/content.json', import.meta.url)))
  assert.deepEqual(Object.keys(seed).sort(), SECTIONS.map((s) => s.key).sort())
  for (const s of SECTIONS) for (const d of s.kind === 'list' ? seed[s.key] : [seed[s.key]]) if (!d.hidden) assert.deepEqual(check(s, d).errs, {}, s.key)
})

test('first start puts the site live, same as a build from the repository', () => {
  const out = path.join(dir, 'plain')
  execFileSync('python3', [fileURLToPath(new URL('../../tools/build_website.py', import.meta.url))], { env: { ...process.env, SITE_OUT: out, PORTAL_API: `http://127.0.0.1:${portal.address().port}` } })
  const pages = fs.readdirSync(out).filter((f) => f.endsWith('.html'))
  assert.equal(pages.length, 132)
  for (const f of pages) assert.equal(livePage(f), fs.readFileSync(path.join(out, f), 'utf8'), f)
})

test('nothing works without a login', async () => {
  const c = client()
  for (const [m, u] of [['GET', '/api/me'], ['GET', '/api/s/notices'], ['GET', '/api/overview'], ['POST', '/api/publish'], ['POST', '/api/upload/pdf'], ['GET', '/api/users'], ['POST', '/api/releases/1/restore']]) assert.equal((await c(m, u)).status, 401, u)
  assert.notEqual((await c('GET', '/site.db')).status, 200)
  assert.notEqual((await c('GET', '/media/..%2fsite.db')).status, 200)
  assert.equal((await c('GET', '/preview/..%2f..%2fsite.db/')).status, 404)
})

test('forged requests from other websites are refused', async () => {
  const c = await login('editor@example.com')
  assert.equal((await c('POST', '/api/publish', {}, { 'x-requested-with': '' })).status, 403)
  assert.equal((await c('POST', '/api/publish', {}, { origin: 'http://jobportal.admin.test' })).status, 403)
})

test('five wrong passwords lock a login, even sent all at once', async () => {
  await addUser('locked@example.com', 'editor')
  const c = client()
  const r = await Promise.all(Array.from({ length: 9 }, () => c('POST', '/api/login', { email: 'locked@example.com', password: 'wrong' })))
  assert.equal(r.filter((x) => x.status === 401).length, 5)
  assert.equal((await c('POST', '/api/login', { email: 'locked@example.com', password: PW })).status, 429)
})

test('editors cannot manage logins or read the activity log', async () => {
  const c = await login('editor@example.com')
  for (const [m, u] of [['GET', '/api/users'], ['POST', '/api/users'], ['DELETE', '/api/users/boss@example.com'], ['POST', '/api/users/boss@example.com/reset'], ['GET', '/api/activity']]) assert.equal((await c(m, u)).status, 403, u)
})

test('a new login must choose a password first, and two-step codes work once', async () => {
  const boss = await login('boss@example.com')
  const made = await boss('POST', '/api/users', { email: 'New@Example.com', name: 'New Person', role: 'editor' })
  assert.equal(made.status, 201)
  const c = client()
  const first = await c('POST', '/api/login', { email: 'new@example.com', password: made.json.password })
  assert.equal(first.json.user.setup, 'password')
  assert.equal((await c('GET', '/api/s/notices')).status, 403)
  assert.equal((await c('POST', '/api/twostep/start')).status, 403)
  assert.equal((await c('POST', '/api/password', { old: made.json.password, password: 'password1234' })).status, 400)
  assert.equal((await c('POST', '/api/password', { old: made.json.password, password: PW })).status, 200)
  assert.equal((await c('GET', '/api/s/notices')).status, 200)
  const key = (await c('POST', '/api/twostep/start')).json.key.replaceAll(' ', '')
  const step = Math.floor(Date.now() / 30000)
  assert.equal((await c('POST', '/api/twostep/confirm', { code: codeAt(key, step) })).status, 200)
  const d = client()
  assert.deepEqual((await d('POST', '/api/login', { email: 'new@example.com', password: PW })).json, { needCode: true })
  assert.equal((await d('GET', '/api/me')).status, 401)
  assert.equal((await d('POST', '/api/login', { email: 'new@example.com', password: PW, code: codeAt(key, step) })).status, 401, 'same code twice')
  assert.equal((await d('POST', '/api/login', { email: 'new@example.com', password: PW, code: codeAt(key, step + 1) })).status, 200)
  const g = client()
  const tries = []
  for (let i = 0; i < 6; i++) {
    await g('POST', '/api/login', { email: 'new@example.com', password: PW })
    tries.push((await g('POST', '/api/login', { email: 'new@example.com', password: PW, code: '000000' })).status)
  }
  assert.deepEqual(tries, [401, 401, 401, 401, 401, 429], 'codes cannot be guessed endlessly')
  assert.ok(!db.q('SELECT totp FROM users WHERE email = ?').get('new@example.com').totp.includes(key))
  assert.equal((await boss('POST', '/api/users/new@example.com/reset')).status, 200)
  assert.equal((await d('GET', '/api/me')).status, 401, 'reset signs out')
  assert.equal((await boss('DELETE', '/api/users/boss@example.com')).status, 400, 'cannot remove yourself')
})

test('a change is a draft until it is published, and an old version can come back', async () => {
  const c = await login('editor@example.com')
  const add = await c('POST', '/api/s/notices', { title: 'Library closed on 25 December', text: 'Open again 10 \u2013 12 January \u2014 as usual', link: 'contact.html', isNew: true })
  assert.equal(add.status, 201)
  assert.ok(!livePage('index.html').includes('Library closed'))
  const pre = (await c('POST', '/api/preview')).json.url
  const shown = await client()('GET', pre)
  assert.ok(shown.text.includes('Library closed'))
  assert.match(shown.headers.get('content-security-policy'), /^sandbox /)
  assert.ok(!shown.headers.get('content-security-policy').includes('allow-same-origin'))
  assert.deepEqual((await c('GET', '/api/overview')).json.changed.map((x) => x.key), ['notices'])
  assert.equal((await c('POST', '/api/publish')).status, 200)
  assert.ok(livePage('index.html').includes('Open again 10 to 12 January - as usual'))
  assert.equal((await c('POST', '/api/publish')).status, 400, 'nothing new')
  const first = (await c('GET', '/api/releases')).json.at(-1)
  assert.equal((await c('POST', `/api/releases/${first.id}/restore`)).status, 200)
  assert.ok(livePage('index.html').includes('Library closed'), 'restore alone does not go live')
  assert.equal((await c('POST', '/api/publish')).status, 200)
  assert.ok(!livePage('index.html').includes('Library closed'))
})

test('scripts typed into the content never run on the website', async () => {
  const c = await login('editor@example.com')
  const evil = '"><script>alert(1)</script><img src=x onerror=alert(1)>'
  for (const link of ['javascript:alert(1)', 'JaVaScript:alert(1)', 'data:text/html,x', 'media/../../x', 'https://x.com/"onclick="a', '//evil.example']) assert.equal((await c('POST', '/api/s/notices', { title: 'x', link })).status, 400, link)
  assert.equal((await c('POST', '/api/s/gallery', { caption: 'x', image: { src: 'https://evil.example/x.png', w: 1, h: 1 } })).status, 400)
  const bad = (f) => f.type === 'select' ? f.options[0][0] : f.type === 'link' ? 'https://example.com/?a=1&b=2' : f.type === 'image' ? { src: 'img/icai-bhawan.jpg', w: 5, h: 5 } : f.type === 'date' ? '2099-01-01' : f.type === 'number' ? 7 : f.type === 'bool' ? true
    : f.type === 'lines' ? [evil.slice(0, f.max)] : f.type === 'rows' ? [Object.fromEntries(f.columns.map((x) => [x.name, bad(x)]))] : (f.type === 'page' ? `${evil}\n\n> ${evil}\n\n- ${evil}\n\n|${evil}|\n\n[${evil.replace(/[[\]]/g, '')}](https://example.com)` : evil).slice(0, f.type === 'page' ? undefined : f.max)
  for (const s of SECTIONS) {
    const data = Object.fromEntries(s.fields.map((f) => [f.name, bad(f)]))
    if (s.kind === 'list') assert.equal((await c('POST', `/api/s/${s.key}`, data)).status, 201, s.key)
    else {
      const [cur] = (await c('GET', `/api/s/${s.key}`)).json
      const r = await c('PUT', `/api/s/${s.key}/${s.key}`, { data, version: cur.version })
      assert.equal(r.status, 200, `${s.key} ${r.text}`)
    }
  }
  const r = await c('POST', '/api/publish')
  assert.equal(r.status, 200, r.text)
  for (const f of fs.readdirSync(path.join(dir, 'current')).filter((x) => x.endsWith('.html'))) {
    const t = livePage(f)
    assert.ok(!/<script>|<img src=x/i.test(t), f)
    for (const tag of t.match(/<[a-z][^>]*>/gi)) assert.ok(!/\son\w+=/i.test(tag.replace(/"[^"]*"/g, '""')), `${f} ${tag}`)
  }
  const first = (await c('GET', '/api/releases')).json.at(-1)
  await c('POST', `/api/releases/${first.id}/restore`)
  await c('POST', '/api/publish')
})

test('every list can be emptied and the site still builds', async () => {
  const c = await login('editor@example.com')
  for (const s of SECTIONS.filter((x) => x.kind === 'list')) for (const x of (await c('GET', `/api/s/${s.key}`)).json) await c('DELETE', `/api/s/${s.key}/${x.id}`)
  const r = await c('POST', '/api/publish')
  assert.equal(r.status, 200, r.text)
  await app.locals.start()
  assert.equal((await c('GET', '/api/s/notices')).json.length, 0, 'a restart does not refill an emptied list')
  const first = (await c('GET', '/api/releases')).json.at(-1)
  await c('POST', `/api/releases/${first.id}/restore`)
  assert.equal((await c('POST', '/api/publish')).status, 200)
})

test('two people editing the same thing cannot overwrite each other', async () => {
  const c = await login('editor@example.com')
  const [n] = (await c('GET', '/api/s/notices')).json
  assert.equal((await c('PUT', `/api/s/notices/${n.id}`, { data: { ...n, title: 'One' }, version: n.version })).status, 200)
  assert.equal((await c('PUT', `/api/s/notices/${n.id}`, { data: { ...n, title: 'Two' }, version: n.version })).status, 409)
  const ids = (await c('GET', '/api/s/notices')).json.map((x) => x.id)
  assert.equal((await c('PUT', '/api/s/notices/order', { ids: ids.slice(1) })).status, 409)
  assert.equal((await c('PUT', '/api/s/notices/order', { ids: ids.toReversed() })).status, 200)
  assert.deepEqual((await c('GET', '/api/s/notices')).json.map((x) => x.id), ids.toReversed())
})

test('only real pictures and safe PDFs are accepted', async () => {
  const c = await login('editor@example.com')
  const send = (kind, buf, name) => {
    const f = new FormData()
    f.append('file', new Blob([buf]), name)
    return c('POST', `/api/upload/${kind}?size=400`, f)
  }
  const png = await sharp({ create: { width: 900, height: 600, channels: 3, background: '#2C3A92' } }).png().toBuffer()
  const up = await send('picture', Buffer.concat([png, Buffer.from('<?php evil ?>')]), 'photo.php')
  assert.equal(up.status, 201, up.text)
  assert.deepEqual([up.json.image.w, up.json.image.h], [400, 267])
  assert.match(up.json.image.src, /^media\/[a-f0-9]{24}\.webp$/)
  assert.ok(!fs.readFileSync(path.join(dir, up.json.image.src)).includes('php'))
  assert.equal((await send('picture', '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><script/></svg>', 'x.png')).status, 400)
  assert.equal((await send('picture', '<%@ Page Language="C#" %>', 'logo.aspx')).status, 400)
  const pdf = (x) => `%PDF-1.4\n1 0 obj\n<< /Type /Catalog ${x} >>\nendobj\ntrailer << >>\n%%EOF\n`
  const realPdf = execFileSync('python3', ['-c', 'import io, sys\nfrom PIL import Image\nb = io.BytesIO()\nImage.new("RGB", (300, 400), "white").save(b, "PDF")\nsys.stdout.buffer.write(b.getvalue())'])
  const ok = await send('pdf', realPdf, 'Newsletter.pdf')
  assert.equal(ok.status, 201, ok.text)
  assert.equal((await c('POST', '/api/s/newsletters', { title: 'December 2026', link: ok.json.link })).status, 201)
  assert.equal((await send('pdf', pdf('/OpenAction << /S /JavaScript /JS (app.alert(1)) >>'), 'x.pdf')).status, 400)
  assert.equal((await send('pdf', pdf('/OpenAction << /S /J#61vaScript >>'), 'x.pdf')).status, 400)
  assert.equal((await send('pdf', '<html>not a pdf</html>', 'x.pdf')).status, 400)
  await new Promise((r) => setTimeout(r, 100))
  assert.deepEqual(fs.readdirSync(path.join(dir, 'tmp')), [])
})

// A small PowerPoint made on the spot. extra: more files inside it, such as a macro.
function pptx(extra = {}) {
  const out = path.join(dir, `p${Math.random().toString(36).slice(2)}.pptx`)
  execFileSync('python3', ['-c', `
import json, sys, zipfile
z = zipfile.ZipFile(sys.argv[1], 'w', zipfile.ZIP_DEFLATED)
z.writestr('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>')
z.writestr('_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>')
z.writestr('ppt/presentation.xml', '<?xml version="1.0"?><p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>')
for k, v in json.loads(sys.argv[2]).items():
    z.writestr(k, v)
z.close()
`, out, JSON.stringify(extra)])
  return fs.readFileSync(out)
}

test('uploads carry optional search details to the file and the pages', async () => {
  const c = await login('editor@example.com')
  const send = (kind, buf, name, details = {}) => {
    const f = new FormData()
    for (const [k, v] of Object.entries(details)) f.append(k, v)
    f.append('file', new Blob([buf]), name)
    return c('POST', `/api/upload/${kind}`, f)
  }
  // A real one page PDF (with a proper cross-reference table), as people upload
  const pdf = execFileSync('python3', ['-c', 'import io, sys\nfrom PIL import Image\nb = io.BytesIO()\nImage.new("RGB", (300, 400), "white").save(b, "PDF")\nsys.stdout.buffer.write(b.getvalue())'])
  const up = await send('pdf', pdf, 'gst.pdf', { title: 'GST Workshop 2026', summary: 'Notes on GST returns and input tax credit, from the Branch workshop \u2014 December.', keywords: 'GST, ITC; GST', slug: 'GST Workshop: Returns & ITC' })
  assert.equal(up.status, 201, up.text)
  assert.match(up.json.link, /^media\/gst-workshop-returns-and-itc-[a-f0-9]{8}\.pdf$/)
  assert.equal(up.json.details.keywords, 'GST, ITC')
  assert.equal(up.json.details.summary, 'Notes on GST returns and input tax credit, from the Branch workshop - December.')
  const name = up.json.name
  const inside = execFileSync('python3', ['-c', 'import sys\ntry:\n import pikepdf\nexcept ImportError:\n print("skip"); sys.exit()\np = pikepdf.open(sys.argv[1]); print(p.docinfo.get("/Title"), "|", p.docinfo.get("/Keywords"))', path.join(dir, up.json.link)]).toString().trim()
  if (inside !== 'skip') assert.equal(inside, 'GST Workshop 2026 | GST, ITC')
  assert.equal((await c('GET', `/api/files/${name}`)).json.title, 'GST Workshop 2026')
  assert.equal((await c('GET', '/api/files/..%2Fsite.db')).status, 404)
  assert.equal((await send('pdf', pdf, 'x.pdf', { summary: 'x'.repeat(301) })).status, 400)

  // The summary shows under the title, and in the page's structured data
  assert.equal((await c('POST', '/api/s/background', { title: 'GST workshop notes', date: '2026-12-20', link: up.json.link })).status, 201)
  assert.ok((await c('GET', '/api/overview')).json.changed.some((x) => x.key === 'files'))
  assert.equal((await c('POST', '/api/publish')).status, 200)
  let page = livePage('background-materials.html')
  assert.ok(page.includes('<span class="doc-sum">Notes on GST returns and input tax credit, from the Branch workshop - December.</span>'))
  assert.ok(page.includes('"@type": "DigitalDocument", "name": "GST workshop notes"'))
  assert.ok(page.includes('data-text="gst workshop notes'), 'keywords and summary are searchable')
  assert.equal((await c('GET', '/api/overview')).json.changed.length, 0)

  // Changed later: the page follows at the next publish
  assert.equal((await c('PUT', `/api/files/${name}`, { title: 'GST Workshop 2026', summary: 'Updated summary.', keywords: '', alt: '' })).status, 200)
  assert.deepEqual((await c('GET', '/api/overview')).json.changed.map((x) => x.label), ['Search details of files'])
  await c('POST', '/api/publish')
  page = livePage('background-materials.html')
  assert.ok(page.includes('Updated summary.') && !page.includes('input tax credit, from the Branch'))

  // A picture's words for what it shows are used where the page has none of its own
  const png = await sharp({ create: { width: 500, height: 500, channels: 3, background: '#E8710A' } }).png().toBuffer()
  const pic = await send('picture', png, 'IMG_2201.png', { alt: 'CA. Asha Rao at the investiture', keywords: 'investiture', slug: 'Asha Rao' })
  assert.equal(pic.status, 201, pic.text)
  assert.match(pic.json.image.src, /^media\/asha-rao-[a-f0-9]{8}\.webp$/)
  assert.ok(fs.readFileSync(path.join(dir, pic.json.image.src)).includes('CA. Asha Rao at the investiture'), 'written into the picture as XMP')
  assert.equal((await c('POST', '/api/s/committee', { name: 'Asha Rao', role: 'Member', group: 'committee', photo: pic.json.image })).status, 201)
  await c('POST', '/api/publish')
  assert.ok(livePage('committee.html').includes('alt="CA. Asha Rao at the investiture"'))
})

test('PowerPoint files are checked, and macros are refused', async () => {
  const c = await login('editor@example.com')
  const send = (buf, name, details = {}) => {
    const f = new FormData()
    for (const [k, v] of Object.entries(details)) f.append(k, v)
    f.append('file', new Blob([buf]), name)
    return c('POST', '/api/upload/pptx', f)
  }
  const ok = await send(pptx(), 'Budget talk.pptx', { title: 'Budget 2027 talk', keywords: 'budget' })
  assert.equal(ok.status, 201, ok.text)
  assert.match(ok.json.link, /^media\/budget-2027-talk-[a-f0-9]{8}\.pptx$/)
  const core = execFileSync('python3', ['-c', 'import sys, zipfile; print(zipfile.ZipFile(sys.argv[1]).read("docProps/core.xml").decode())', path.join(dir, ok.json.link)]).toString()
  assert.ok(core.includes('<dc:title>Budget 2027 talk</dc:title>') && core.includes('<cp:keywords>budget</cp:keywords>'), core)
  for (const [extra, why] of [[{ 'ppt/vbaProject.bin': 'x' }, /macros/], [{ 'ppt/embeddings/oleObject1.bin': 'x' }, /embedded/], [{ 'ppt/slides/_rels/slide1.xml.rels': '<Relationships><Relationship Id="r1" Type="x/hyperlink" Target="file:///C:/Windows/calc.exe" TargetMode="External"/></Relationships>' }, /link/]]) {
    const r = await send(pptx(extra), 'bad.pptx')
    assert.equal(r.status, 400, JSON.stringify(extra))
    assert.match(r.json.error, why)
  }
  // A chart linked to the author's own Excel file is fine
  assert.equal((await send(pptx({ 'ppt/charts/_rels/chart1.xml.rels': '<Relationships><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/oleObject" Target="file:///C:\\Budget\\Slides.xlsx" TargetMode="External"/></Relationships>' }), 'chart.pptx')).status, 201)
  assert.equal((await send('PK\u0003\u0004 not a zip', 'x.pptx')).status, 400)
  assert.equal((await send(pdfLike(), 'x.pptx')).status, 400)
})
const pdfLike = () => '%PDF-1.4\n%%EOF\n'

test('an item comes off the website after its last day, drafts stay drafts', async () => {
  const c = await login('editor@example.com')
  const day = (n) => new Date(Date.now() + 5.5 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10)
  await c('POST', '/api/s/notices', { title: 'Ends tonight', link: 'contact.html', until: day(0) })
  await c('POST', '/api/publish')
  assert.ok(livePage('index.html').includes('Ends tonight'))
  // Pretend the live version was published two days ago with a last day of yesterday.
  const r = db.q('SELECT id, content FROM releases ORDER BY id DESC LIMIT 1').get()
  db.q('UPDATE releases SET content = ? WHERE id = ?').run(r.content.replaceAll(day(0), day(-1)), r.id)
  await c('POST', '/api/s/notices', { title: 'Unpublished draft', link: 'contact.html' })
  app.locals.setLastBuildDay(day(-2))
  assert.equal(await app.locals.freshen(), true)
  assert.ok(!livePage('index.html').includes('Ends tonight'))
  assert.ok(!livePage('index.html').includes('Unpublished draft'))
})

test('a failed build leaves the live site alone', async () => {
  const before = fs.readlinkSync(path.join(dir, 'current'))
  const c = await login('editor@example.com')
  const old = process.env.PATH
  process.env.PATH = '/nowhere'
  const r = await c('POST', '/api/publish')
  process.env.PATH = old
  assert.equal(r.status, 500)
  assert.equal(fs.readlinkSync(path.join(dir, 'current')), before)
  assert.ok((await c('GET', '/api/overview')).json.changed.length > 0)
})

test('portal events are written into the pages, and odd ones are skipped', async () => {
  const ev = (id, title, startDate, more) => ({ id, title, startDate, startTime: '17:00', endTime: '20:30', venue: 'ICAI Bhawan', categories: { member: { enabled: true } }, ...more })
  portalEvents = [ev(1, 'Budget <script>alert(1)</script> seminar', '2099-02-03'), ev(2, 'Student meet', '2099-02-04', { categories: { student: { enabled: true } } }), ev(3, 'Long over', '2020-01-01'), ev(4, 'Odd date', 'soon'), ev(5, 'Odd time', '2099-03-01', { startTime: 'x' }), null, 7]
  assert.equal(await app.locals.freshen(), true)
  const p = livePage('member-events.html')
  assert.ok(p.includes('Budget &lt;script&gt;') && p.includes('5 pm to 8:30 pm') && p.includes('/event/1"'))
  assert.ok(!p.includes('Long over') && !p.includes('Student meet') && !p.includes('Odd'))
  assert.ok(livePage('student-events.html').includes('Student meet'))
  assert.equal(await app.locals.freshen(), false, 'no rebuild when nothing changed')
  portalEvents = null
  assert.equal(await app.locals.freshen(), false)
  assert.ok(livePage('member-events.html').includes('/event/1"'), 'the last list stays when the portal is down')
})

test('search details: every page has its own title, description and address', () => {
  const titles = new Set()
  const map = livePage('sitemap.xml')
  assert.match(map, /<lastmod>\d{4}-\d\d-\d\d<\/lastmod>/)
  for (const f of fs.readdirSync(path.join(dir, 'current')).filter((x) => x.endsWith('.html') && x !== '404.html')) {
    const t = livePage(f)
    const title = t.match(/<title>(.*?)<\/title>/)[1]
    assert.ok(title.replace(/&[a-z0-9#]+;/gi, 'x').length < 75 && !titles.has(title), f)
    titles.add(title)
    const address = t.match(/rel="canonical" href="(.*?)"/)[1]
    assert.equal(map.includes(`<loc>${address}</loc>`), !t.includes('content="noindex'), f)
    for (const [, j] of t.matchAll(/ld\+json">(.*?)<\/script>/g)) JSON.parse(j)
    for (const [, h] of t.matchAll(/href="([a-z0-9-]+)(?:#[^"]*)?"/g)) assert.ok(fs.existsSync(path.join(dir, 'current', `${h}.html`)), `${f} links to ${h}`)
  }
  assert.ok(livePage('itt-results.html').includes('content="noindex'))
})

test('queries from the contact page: staff see them and mark them answered, only admins delete', async () => {
  const store = openQueries(path.join(dir, 'queries.db'))
  const id = store.add({ name: 'Asha Rao', email: 'asha@example.com', mobile: '', topic: 'Membership', message: 'How do I transfer my membership to Bengaluru?' })
  const ed = await login('editor@example.com')
  const r = await ed('GET', '/api/queries')
  assert.equal(r.status, 200)
  const q = r.json.list.find((x) => x.id === id)
  assert.equal(q.topic, 'Membership')
  assert.equal(q.answeredAt, null)
  assert.equal((await ed('POST', `/api/queries/${id}`, { answered: true })).status, 200)
  assert.ok(store.get(id).answered_at)
  assert.equal(store.get(id).answered_by, 'editor@example.com')
  assert.equal((await ed('DELETE', `/api/queries/${id}`)).status, 403, 'editors cannot delete')
  const boss = await login('boss@example.com')
  assert.equal((await boss('DELETE', `/api/queries/${id}`)).status, 200)
  assert.equal(store.get(id), undefined)
  assert.equal((await boss('POST', '/api/queries/nope', { answered: true })).status, 404)
  const log = (await boss('GET', '/api/activity')).json.map((a) => a.action)
  assert.ok(log.includes('Marked a query answered') && log.includes('Deleted a query'))
  store.close()
})

test('e-subscription sign ups: staff see and download them, only admins remove', async () => {
  const store = openQueries(path.join(dir, 'queries.db'))
  store.subscribe({ membershipNo: '212345', surname: 'Rao', firstName: 'Asha', middleName: '', address: '12, 3rd Cross, Jayanagar', city: 'Bengaluru', mobile: '+91 98450 12345', email: 'asha@gmail.com', emailUpdates: true })
  store.subscribe({ membershipNo: '254321', surname: '=HYPERLINK("x")', firstName: 'Ravi', middleName: 'K', address: 'MG Road, "Unit 4"', city: 'Bengaluru', mobile: '+91 70123 45678', email: 'ravi@example.com', emailUpdates: false })
  const ed = await login('editor@example.com')
  const r = await ed('GET', '/api/subscribers')
  assert.equal(r.status, 200)
  assert.equal(r.json.list.length, 2)
  assert.equal(r.json.list.find((x) => x.membershipNo === '212345').firstName, 'Asha')
  const csv = await ed('GET', '/api/subscribers.csv')
  assert.equal(csv.status, 200)
  assert.match(csv.headers.get('content-disposition'), /attachment; filename="branch-updates-subscribers-\d{4}-\d{2}-\d{2}\.csv"/)
  assert.ok(csv.text.startsWith('"Membership No."'), 'the reader drops the BOM that tells Excel it is UTF-8; the end to end check looks for it')
  assert.ok(csv.text.includes('"98450 12345"'))
  assert.ok(csv.text.includes(`"'=HYPERLINK(""x"")"`), 'a cell that looks like a formula is kept as text')
  assert.ok(csv.text.includes('"MG Road, ""Unit 4"""'))
  assert.equal((await ed('DELETE', '/api/subscribers/212345')).status, 403, 'editors cannot remove')
  const boss = await login('boss@example.com')
  assert.equal((await boss('DELETE', '/api/subscribers/212345')).status, 200)
  assert.equal((await boss('DELETE', '/api/subscribers/212345')).status, 404)
  assert.equal(store.subscribers().length, 1)
  const log = (await boss('GET', '/api/activity')).json.map((a) => a.action)
  assert.ok(log.includes('Downloaded the subscribers list') && log.includes('Removed a member from branch updates'))
  store.close()
})
