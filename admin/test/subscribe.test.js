// The UPDATES e-subscription sign up (src/forms.js /api/subscribe) and its picture captcha (src/captcha.js)
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { createCaptcha, drawSvg, makeText } from '../src/captcha.js'
import { checkSubscription, createForms, domainTakesMail, formsConfig, mobileNumber } from '../src/forms.js'
import { openQueries } from '../src/queries.js'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'icai-sub-'))
const SITE = 'https://bangaloreicai.org'
const quiet = { error() {} }
// A clock the tests move by hand, so nothing has to wait 2 seconds
let clock = Date.now()
const now = () => clock
const png = async () => Buffer.from('png')
let store, server, base, captcha, answer = 'ACD34'

const good = { membershipNo: '212345', surname: 'Rao', firstName: 'Asha', middleName: '', address: '12, 3rd Cross, Jayanagar', city: 'Bengaluru', mobile: '098450 12345', email: 'Asha.Rao@Gmail.com', emailUpdates: true, consent: true }

before(async () => {
  store = openQueries(path.join(dir, 'queries.db'))
  captcha = createCaptcha('c'.repeat(40), png, { text: () => answer, now })
  const cfg = formsConfig({ NODE_ENV: 'production', FORMS_KEY: 'k'.repeat(40), SITE_URL: SITE, MAIL_FROM: 'website@example.com', QUERIES_PER_HOUR: '4' })
  const forms = createForms(cfg, store, null, quiet, { captcha, domainTakesMail: async (e) => !e.endsWith('@gmial.com') })
  await new Promise((ok) => { server = http.createServer(forms.handler).listen(0, '127.0.0.1', ok) })
  base = `http://127.0.0.1:${server.address().port}`
})
after(() => { server.close(); store.close(); fs.rmSync(dir, { recursive: true, force: true }) })

const picture = async () => { const d = await (await fetch(`${base}/api/captcha`)).json(); clock += 5000; return d }
const post = (body, ip = '203.0.113.9') => fetch(`${base}/api/subscribe`, { method: 'POST', headers: { 'content-type': 'application/json', origin: SITE, 'x-real-ip': ip }, body: JSON.stringify(body) })
const signUp = async (x, ip) => { const { token } = await picture(); return post({ ...x, captchaToken: token, captcha: answer.toLowerCase() }, ip) }

test('captcha pictures use clear letters and come as PNG', async () => {
  for (let i = 0; i < 50; i++) assert.match(makeText(), /^[ACDEFHJKLMNPRTUVWXY34679]{5}$/)
  const svg = drawSvg('ACD34')
  assert.match(svg, /^<svg[^>]+width="220" height="70"/)
  assert.doesNotMatch(svg, /ACD34|<text/, 'the answer is never in the picture as text')
  const d = await picture()
  assert.match(d.image, /^data:image\/png;base64,/)
  assert.doesNotMatch(d.token, /ACD34/i)
})

test('each captcha works once, not too fast and not too late', async () => {
  const c = createCaptcha('x'.repeat(40), png, { text: () => 'HJK79', now })
  const a = await c.make()
  assert.equal(c.check(a.token, 'HJK79'), 'fast')
  clock += 3000
  assert.equal(c.check(a.token, 'hjk 79'), 'ok', 'case and spaces do not matter')
  assert.equal(c.check(a.token, 'HJK79'), 'used')
  const b = await c.make()
  clock += 3000
  assert.equal(c.check(b.token, 'HJK7O'), 'wrong')
  assert.equal(c.check(b.token, 'HJK79'), 'used', 'a wrong try uses it up')
  const old = await c.make()
  clock += 11 * 60_000
  assert.equal(c.check(old.token, 'HJK79'), 'old')
  assert.equal(c.check('', 'HJK79'), 'missing')
  const [t, n] = (await c.make()).token.split('.')
  clock += 3000
  assert.equal(c.check(`${t}.${n}.forged`, 'HJK79'), 'wrong')
})

test('checks the member details', () => {
  assert.equal(checkSubscription(good)[1], '')
  const [x] = checkSubscription(good)
  assert.equal(x.mobile, '+91 98450 12345')
  assert.equal(x.email, 'asha.rao@gmail.com')
  assert.equal(mobileNumber('+91-98450-12345'), '+91 98450 12345')
  assert.equal(mobileNumber('919845012345'), '+91 98450 12345')
  assert.equal(mobileNumber('5845012345'), '', 'Indian mobiles start with 6 to 9')
  assert.equal(mobileNumber('98450 1234'), '')
  assert.equal(checkSubscription({ ...good, membershipNo: '21234' })[2], 'membershipNo')
  assert.equal(checkSubscription({ ...good, surname: '' })[2], 'surname')
  assert.equal(checkSubscription({ ...good, firstName: 'Asha1' })[2], 'firstName')
  assert.equal(checkSubscription({ ...good, middleName: 'K.' })[1], '', 'initials are fine')
  assert.equal(checkSubscription({ ...good, address: 'BLR' })[2], 'address')
  assert.equal(checkSubscription({ ...good, mobile: '12345' })[2], 'mobile')
  assert.equal(checkSubscription({ ...good, email: 'asha@' })[2], 'email')
  assert.equal(checkSubscription({ ...good, consent: false })[2], 'consent')
  assert.equal(checkSubscription({ ...good, consent: 'true' })[2], 'consent', 'only a real tick counts')
  assert.equal(checkSubscription({ ...good, firstName: 'ಆಶಾ' })[1], '', 'names in Kannada are fine')
})

test('a domain that takes no mail is refused, a slow DNS is not', async () => {
  const no = Object.assign(new Error('x'), { code: 'ENOTFOUND' })
  const dnsWorks = async (d) => { if (d === 'gmail.com') return [{ exchange: 'mx.google.com' }]; throw no }
  assert.equal(await domainTakesMail('a@gmial.com', dnsWorks), false)
  assert.equal(await domainTakesMail('a@firm-example.in', async () => [{ exchange: 'mx.firm-example.in' }]), true)
  assert.equal(await domainTakesMail('a@firm-example.in', async () => { throw Object.assign(new Error('x'), { code: 'ESERVFAIL' }) }), true)
  assert.equal(await domainTakesMail('a@gmial.com', async () => { throw no }), true, 'if our DNS is down, nobody is blocked')
  assert.equal(await domainTakesMail('a@gmail.com', async () => { throw no }), true, 'big providers are never looked up')
})

test('signs up a member, and the same number again updates the details', async () => {
  let r = await signUp(good)
  assert.equal(r.status, 200)
  assert.deepEqual(await r.json(), { ok: true, status: 'new' })
  r = await signUp({ ...good, mobile: '7012345678', city: 'Bangalore' })
  assert.deepEqual(await r.json(), { ok: true, status: 'updated' })
  const list = store.subscribers()
  assert.equal(list.length, 1)
  assert.equal(list[0].mobile, '+91 70123 45678')
  assert.equal(list[0].city, 'Bangalore')
  assert.equal(list[0].email, 'asha.rao@gmail.com')
})

test('refuses a wrong captcha, a fast one, a reused one and bad details', async () => {
  const { token } = await picture()
  let r = await post({ ...good, membershipNo: '200001', captchaToken: token, captcha: 'ZZZZZ' })
  let d = await r.json()
  assert.equal(r.status, 400); assert.equal(d.newCaptcha, true); assert.equal(d.field, 'captcha')
  r = await post({ ...good, membershipNo: '200001', captchaToken: token, captcha: answer })
  assert.equal(r.status, 400, 'that picture is used up')

  const fresh = (await (await fetch(`${base}/api/captcha`)).json()).token
  d = await (await post({ ...good, membershipNo: '200001', captchaToken: fresh, captcha: answer })).json()
  assert.equal(d.retry, true, 'sent within 2 seconds of the picture')

  r = await signUp({ ...good, membershipNo: '200001', email: 'asha@gmial.com' })
  d = await r.json()
  assert.equal(r.status, 422); assert.equal(d.field, 'email'); assert.match(d.error, /gmial\.com/)

  r = await signUp({ ...good, membershipNo: '200001', mobile: '1234' })
  assert.equal((await r.json()).field, 'mobile')
  assert.equal(store.subscribers().length, 1, 'nothing new saved')
})

test('a filled trap field, another site or a flood saves nothing', async () => {
  const before = store.subscribers().length
  let r = await post({ ...good, membershipNo: '200002', website: 'http://spam.example' })
  assert.equal(r.status, 200)
  r = await fetch(`${base}/api/subscribe`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: '{}' })
  assert.equal(r.status, 403)
  const codes = []
  for (let i = 0; i < 6; i++) codes.push((await signUp({ ...good, membershipNo: `30000${i}` }, '198.51.100.4')).status)
  assert.deepEqual(codes, [200, 200, 200, 200, 429, 429])
  assert.equal(store.subscribers().length, before + 4)
  assert.equal(store.unsubscribe('300000'), true)
  assert.equal(store.unsubscribe('300000'), false)
})
