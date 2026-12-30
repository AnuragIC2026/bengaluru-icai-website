// A picture captcha made on our own server: no outside service, no cookies, nothing sent to anyone.
// The letters are drawn as lines (not text), so the answer is not in the page code, and the
// picture needs no fonts on the server. The answer is kept only inside a signed token.
import crypto from 'node:crypto'

// Letters and numbers that are hard to mix up (no O/0, I/1, B/8, S/5, G, Q, Z/2)
const GLYPHS = {
  A: [[[0, 14], [5, 0], [10, 14]], [[2, 8], [8, 8]]],
  C: [[[10, 2], [7, 0], [3, 0], [0, 3], [0, 11], [3, 14], [7, 14], [10, 12]]],
  D: [[[0, 0], [0, 14], [6, 14], [10, 10], [10, 4], [6, 0], [0, 0]]],
  E: [[[10, 0], [0, 0], [0, 14], [10, 14]], [[0, 7], [7, 7]]],
  F: [[[10, 0], [0, 0], [0, 14]], [[0, 7], [7, 7]]],
  H: [[[0, 0], [0, 14]], [[10, 0], [10, 14]], [[0, 7], [10, 7]]],
  J: [[[10, 0], [10, 11], [7, 14], [3, 14], [0, 11]]],
  K: [[[0, 0], [0, 14]], [[10, 0], [0, 8]], [[3, 6], [10, 14]]],
  L: [[[0, 0], [0, 14], [10, 14]]],
  M: [[[0, 14], [0, 0], [5, 8], [10, 0], [10, 14]]],
  N: [[[0, 14], [0, 0], [10, 14], [10, 0]]],
  P: [[[0, 14], [0, 0], [7, 0], [10, 3], [10, 5], [7, 8], [0, 8]]],
  R: [[[0, 14], [0, 0], [7, 0], [10, 3], [10, 5], [7, 8], [0, 8]], [[5, 8], [10, 14]]],
  T: [[[0, 0], [10, 0]], [[5, 0], [5, 14]]],
  U: [[[0, 0], [0, 11], [3, 14], [7, 14], [10, 11], [10, 0]]],
  V: [[[0, 0], [5, 14], [10, 0]]],
  W: [[[0, 0], [2, 14], [5, 6], [8, 14], [10, 0]]],
  X: [[[0, 0], [10, 14]], [[10, 0], [0, 14]]],
  Y: [[[0, 0], [5, 7], [10, 0]], [[5, 7], [5, 14]]],
  3: [[[0, 1], [3, 0], [7, 0], [10, 3], [7, 7], [10, 11], [7, 14], [3, 14], [0, 13]], [[4, 7], [7, 7]]],
  4: [[[8, 14], [8, 0], [0, 10], [10, 10]]],
  6: [[[9, 1], [6, 0], [3, 0], [0, 4], [0, 11], [3, 14], [7, 14], [10, 11], [10, 9], [7, 7], [3, 7], [0, 9]]],
  7: [[[0, 0], [10, 0], [4, 14]]],
  9: [[[10, 5], [7, 7], [3, 7], [0, 5], [0, 3], [3, 0], [7, 0], [10, 3], [10, 10], [7, 14], [3, 14], [1, 13]]],
}
const CHARS = Object.keys(GLYPHS)
const W = 220, H = 70, LEN = 5
const rnd = (a, b) => a + crypto.randomInt(0, 10_000) / 10_000 * (b - a)
const pick = (xs) => xs[crypto.randomInt(0, xs.length)]

export function makeText() {
  let t = ''
  for (let i = 0; i < LEN; i++) t += pick(CHARS)
  return t
}

// The picture as SVG made of lines only
export function drawSvg(text) {
  const inks = ['#1E2A78', '#3A2C8F', '#7A2E4F', '#0E5E5E', '#5A3A12']
  let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`
  out += `<rect width="${W}" height="${H}" fill="#F3F4FB"/>`
  // faint noise behind the letters
  for (let i = 0; i < 6; i++) out += `<path d="M${rnd(0, 40)} ${rnd(5, 65)} Q${rnd(60, 160)} ${rnd(-10, 80)} ${rnd(180, 220)} ${rnd(5, 65)}" stroke="#B9BFDE" stroke-width="${rnd(1, 2.2).toFixed(1)}" fill="none"/>`
  for (let i = 0; i < 40; i++) out += `<circle cx="${rnd(0, W).toFixed(1)}" cy="${rnd(0, H).toFixed(1)}" r="${rnd(0.6, 1.6).toFixed(1)}" fill="#AEB5D9"/>`
  const step = (W - 30) / LEN
  ;[...text].forEach((ch, i) => {
    const s = rnd(2.4, 3)
    const x0 = 18 + i * step + rnd(-4, 4), y0 = (H - 14 * s) / 2 + rnd(-5, 5)
    const rot = rnd(-18, 18).toFixed(1), cx = x0 + 5 * s, cy = y0 + 7 * s
    const lines = GLYPHS[ch].map((pts) => 'M' + pts.map(([x, y]) => `${(x0 + x * s + rnd(-1.2, 1.2)).toFixed(1)} ${(y0 + y * s + rnd(-1.2, 1.2)).toFixed(1)}`).join(' L')).join(' ')
    out += `<path d="${lines}" transform="rotate(${rot} ${cx.toFixed(1)} ${cy.toFixed(1)})" stroke="${pick(inks)}" stroke-width="${rnd(3, 4).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`
  })
  // two lines across the letters
  for (let i = 0; i < 2; i++) out += `<path d="M0 ${rnd(15, 55)} C${rnd(50, 90)} ${rnd(0, 70)} ${rnd(130, 170)} ${rnd(0, 70)} ${W} ${rnd(15, 55)}" stroke="#5D66A8" stroke-width="1.6" fill="none" opacity=".75"/>`
  return out + '</svg>'
}

// text and now can be swapped in tests, so a test knows the answer and need not wait
export function createCaptcha(key, png, { text: newText = makeText, now = Date.now } = {}) {
  const used = new Map()
  const sign = (body, answer) => crypto.createHmac('sha256', key).update(`cap:${body}:${answer}`).digest('base64url')
  const tidy = () => { const t0 = now(); for (const [k, t] of used) if (t0 - t > 15 * 60_000) used.delete(k) }
  return {
    // A new captcha: the picture (PNG, as a data address) and a token that carries the answer in signed form
    async make() {
      const text = newText()
      const body = `${now()}.${crypto.randomBytes(9).toString('base64url')}`
      const img = await png(drawSvg(text))
      return { token: `${body}.${sign(body, text)}`, image: `data:image/png;base64,${img.toString('base64')}` }
    },
    // Each captcha can be tried once: right or wrong, a new picture is needed after that
    check(token, answer) {
      const [t, n, s] = String(token || '').split('.')
      if (!t || !n || !s) return 'missing'
      const age = now() - Number(t)
      if (!(age >= 2000 && age <= 10 * 60_000)) return age < 2000 ? 'fast' : 'old'
      if (used.has(n)) return 'used'
      used.set(n, now())
      if (used.size > 20_000) tidy()
      const want = Buffer.from(sign(`${t}.${n}`, String(answer || '').toUpperCase().replace(/\s+/g, '')))
      const got = Buffer.from(s)
      return want.length === got.length && crypto.timingSafeEqual(want, got) ? 'ok' : 'wrong'
    },
  }
}
