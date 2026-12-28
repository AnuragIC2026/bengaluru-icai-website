// The contact page query form service (src/forms.js)
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { checkQuery, createForms, formsConfig } from '../src/forms.js'
import { openQueries } from '../src/queries.js'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'icai-forms-'))
const SITE = 'https://bangaloreicai.org'
const quiet = { error() {} }
let store, server, base, sent, mailOk, forms

const good = { name: 'Asha Rao', email: 'Asha@Example.com', mobile: '+91 98450 12345', topic: 'Events and CPE', message: 'When does the next GST study circle start?' }

before(async () => {
  store = openQueries(path.join(dir, 'queries.db'))
  sent = []
  mailOk = true
  const mailer = { sendMail: async (m) => { if (!mailOk) throw new Error('smtp down'); sent.push(m) } }
  const cfg = formsConfig({ NODE_ENV: 'production', FORMS_KEY: 'k'.repeat(40), SITE_URL: SITE, MAIL_FROM: 'website@example.com', QUERIES_PER_HOUR: '3' })
  forms = createForms(cfg, store, mailer, quiet)
  await new Promise((ok) => { server = http.createServer(forms.handler).listen(0, '127.0.0.1', ok) })
  base = `http://127.0.0.1:${server.address().port}`
})
after(() => { server.close(); store.close(); fs.rmSync(dir, { recursive: true, force: true }) })

const start = async () => (await (await fetch(`${base}/api/query/start`)).json()).token
const post = (body, headers = {}) => fetch(`${base}/api/query`, { method: 'POST', headers: { 'content-type': 'application/json', origin: SITE, 'x-real-ip': '203.0.113.7', ...headers }, body: JSON.stringify(body) })
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms))

test('checks what people type', () => {
  assert.equal(checkQuery(good)[1], '')
  assert.equal(checkQuery(good)[0].email, 'asha@example.com')
  assert.match(checkQuery({ ...good, email: 'not an email' })[1], /valid email/)
  assert.match(checkQuery({ ...good, topic: 'Lottery' })[1], /what your query is about/)
  assert.match(checkQuery({ ...good, message: 'hi' })[1], /little more/)
  assert.match(checkQuery({ ...good, message: 'see http://a.example http://b.example www.c.example' })[1], /links/)
  assert.match(checkQuery({ ...good, mobile: 'call me' })[1], /mobile/)
  assert.equal(checkQuery({ ...good, mobile: '' })[1], '', 'mobile is optional')
  assert.equal(checkQuery({ ...good, name: 'Asha\r\nBcc: x@evil.example' })[0].name, 'Asha Bcc: x@evil.example', 'no line breaks reach email headers')
})

test('refuses posts from other sites, odd methods and forms sent too fast', async () => {
  const t = await start()
  assert.equal((await post({ ...good, token: t }, { origin: 'https://evil.example' })).status, 403)
  assert.equal((await fetch(`${base}/api/query`, { method: 'PUT' })).status, 405)
  const fast = await post({ ...good, token: t })
  assert.equal(fast.status, 400, 'sent within 3 seconds of the token')
  assert.equal((await fast.json()).retry, true)
  assert.equal((await post({ ...good, token: 'forged.token' })).status, 400)
  assert.equal(store.list().length, 0)
})

test('a filled in trap field looks fine to the bot but saves nothing', async () => {
  const r = await post({ ...good, website: 'http://spam.example', token: 'x' })
  assert.equal(r.status, 200)
  assert.equal(store.list().length, 0)
})

test('a real query is saved and emailed, with the sender as Reply-To', async () => {
  const t = await start()
  await wait(3100)
  const r = await post({ ...good, token: t })
  assert.equal(r.status, 200)
  await wait(50)
  const [q] = store.list()
  assert.equal(q.name, 'Asha Rao')
  assert.ok(q.emailed_at)
  assert.equal(sent.length, 1)
  assert.equal(sent[0].replyTo.address, 'asha@example.com')
  assert.match(sent[0].subject, /Events and CPE, from Asha Rao/)
  assert.match(sent[0].text, /GST study circle/)
})

test('if email fails the query is kept and sent on the next try', async () => {
  mailOk = false
  const t = await start()
  await wait(3100)
  assert.equal((await post({ ...good, name: 'Ravi K', token: t })).status, 200)
  await wait(50)
  assert.equal(store.unsent().length, 1)
  mailOk = true
  await forms.retry()
  assert.equal(store.unsent().length, 0)
  assert.equal(sent.at(-1).replyTo.name, 'Ravi K')
})

test('one connection can send only a few an hour', async () => {
  const t = await start()
  await wait(3100)
  // Two were sent from this address above, the limit is 3
  assert.equal((await post({ ...good, token: t })).status, 200)
  assert.equal((await post({ ...good, token: t })).status, 429)
  assert.equal((await post({ ...good, token: t }, { 'x-real-ip': '198.51.100.9' })).status, 200, 'another visitor is not affected')
})

test('old queries are deleted after 12 months', () => {
  const id = store.add({ ...good, name: 'Old one' })
  // pretend it was sent long ago
  const raw = new DatabaseSync(path.join(dir, 'queries.db'))
  raw.prepare('UPDATE queries SET at = ? WHERE id = ?').run('2020-01-01T00:00:00.000Z', id)
  raw.close()
  assert.equal(store.purge(), 1)
  assert.equal(store.get(id), undefined)
})
