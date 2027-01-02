// Newsletter book view: shows a PDF as a book whose pages turn, on the newsletter-reader page.
// The PDF is read with pdf.js and only the pages near the open one are drawn, so a 90 page issue
// opens quickly on a phone. Pages turn with St.PageFlip. Both are in vendor/ (see vendor/README.md).
import * as pdfjs from './vendor/pdfjs-6.5.438/pdf.min.js'

const $ = (s, el = document) => el.querySelector(s)
const root = $('.reader')
const BASE = new URL('./vendor/pdfjs-6.5.438/', import.meta.url).href
pdfjs.GlobalWorkerOptions.workerSrc = BASE + 'pdf.worker.min.js'

const stage = $('.rd-stage', root)
const book = $('.rd-book', root)
const msg = $('.rd-msg', root)
const count = $('.rd-count', root)
const btn = (n) => $(`[data-rd="${n}"]`, root)
const say = (t, bad) => { msg.hidden = !t; msg.textContent = t || ''; msg.classList.toggle('bad', !!bad) }

// Only PDFs on this website: old newsletters keep their old addresses, new ones are uploaded in the admin
const params = new URLSearchParams(location.search)
const rel = params.get('f') || ''
const file = (() => {
  if (!/^(assets\/uploads|images\/icons|downloads|media)\/[\w./%-]+\.pdf$/i.test(rel) || rel.includes('..')) return null
  const u = new URL(rel, location.href)
  return u.origin === location.origin ? u : null
})()
const title = (params.get('t') || '').slice(0, 80)
if (title) {
  $('.rd-title', root).textContent = title
  document.title = `${title} | ${document.title.split(' | ').pop()}`
}
const dl = btn('download')
if (file) { dl.href = file.href; dl.hidden = false }

function failed(e) {
  stage.classList.remove('loading')
  const missing = e && (e.name === 'MissingPDFException' || e.status === 404 || /Missing PDF|404/.test(String(e.message)))
  if (!missing) console.error(e)
  say(missing ? 'This newsletter could not be found. It may have moved: please see the list of newsletters.' : 'The book view could not open this newsletter. You can still download it with the button above.', true)
}

async function main() {
  if (!file) { failed({ status: 404 }); return }
  if (typeof window.St?.PageFlip !== 'function') throw new Error('page-flip did not load')
  say('Opening the newsletter')
  const task = pdfjs.getDocument({
    url: file.href,
    isEvalSupported: false,
    // Fetch only the pages needed, in pieces (the server sends parts of the file)
    disableAutoFetch: true,
    rangeChunkSize: 256 * 1024,
    standardFontDataUrl: BASE + 'standard_fonts/',
    wasmUrl: BASE + 'wasm/',
    // The site's security rules allow no WebAssembly, so pdf.js uses its plain JavaScript decoders
    useWasm: false,
    enableXfa: false,
  })
  task.onProgress = ({ loaded, total }) => { if (total) say(`Opening the newsletter, ${Math.min(99, Math.round((loaded / total) * 100))}%`) }
  const pdf = await task.promise
  task.onProgress = null
  const n = pdf.numPages
  const first = await pdf.getPage(1)
  const vp1 = first.getViewport({ scale: 1 })
  const ratio = vp1.height / vp1.width

  // One empty page per PDF page. A canvas is drawn into it when the page comes near.
  const pages = []
  for (let i = 1; i <= n; i++) {
    const d = document.createElement('div')
    d.className = 'rd-page'
    if (i === 1 || i === n) d.dataset.density = 'hard'
    d.innerHTML = `<span class="rd-ph">Page ${i}</span>`
    book.append(d)
    pages.push(d)
  }

  // The whole page fits on the screen: no scrolling to see the bottom of a page
  const W = 560
  const tall = Math.max(420, window.innerHeight - 170)
  const flip = new window.St.PageFlip(book, {
    width: W, height: Math.round(W * ratio),
    size: 'stretch', minWidth: 240, maxWidth: Math.round(tall / ratio), minHeight: Math.round(240 * ratio), maxHeight: tall,
    showCover: true, usePortrait: true, autoSize: true, maxShadowOpacity: 0.35, flippingTime: 650,
    mobileScrollSupport: false, showPageCorners: true, startPage: Math.max(0, Math.min(n - 1, Number(params.get('p') || 1) - 1)),
  })
  flip.loadFromHTML(pages)
  stage.classList.remove('loading')
  say('')
  // Bring the toolbar to the top, so the whole spread is on screen
  const bar = $('.rd-bar', root)
  if (stage.getBoundingClientRect().bottom > window.innerHeight) window.scrollTo({ top: window.scrollY + bar.getBoundingClientRect().top - 8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })

  // Draw pages near the open one, sharp enough for the screen, and let go of far ones to save memory
  const drawn = new Map()
  const busy = new Set()
  async function draw(i) {
    const el = pages[i]
    if (!el || busy.has(i)) return
    const w = Math.ceil(el.getBoundingClientRect().width || book.clientWidth / 2)
    const want = Math.min(2.5, window.devicePixelRatio || 1) * Math.max(w, 200)
    if ((drawn.get(i) || 0) >= want * 0.95) return
    busy.add(i)
    try {
      const page = await pdf.getPage(i + 1)
      const vp = page.getViewport({ scale: want / page.getViewport({ scale: 1 }).width })
      const c = document.createElement('canvas')
      c.width = Math.floor(vp.width); c.height = Math.floor(vp.height)
      c.setAttribute('aria-hidden', 'true')
      await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vp }).promise
      el.replaceChildren(c)
      drawn.set(i, want)
    } catch (e) { console.error(e) } finally { busy.delete(i) }
  }
  function around(at) {
    const near = [at, at + 1, at - 1, at + 2, at + 3, at - 2, at + 4, at - 3]
    near.forEach((i) => { if (i >= 0 && i < n) draw(i) })
    for (const i of [...drawn.keys()]) {
      if (Math.abs(i - at) > 10) { pages[i].replaceChildren(Object.assign(document.createElement('span'), { className: 'rd-ph', textContent: `Page ${i + 1}` })); drawn.delete(i) }
    }
  }

  function update() {
    const at = flip.getCurrentPageIndex()
    const two = flip.getOrientation() === 'landscape' && at > 0 && at < n - 1
    const a = at + 1, b = Math.min(n, at + (two ? 2 : 1))
    count.textContent = a === b ? `Page ${a} of ${n}` : `Pages ${a} and ${b} of ${n}`
    btn('prev').disabled = at <= 0
    btn('next').disabled = at >= n - (two ? 2 : 1)
    btn('first').disabled = at <= 0
    btn('last').disabled = at >= n - (two ? 2 : 1)
    around(at)
  }
  flip.on('flip', update)
  flip.on('changeOrientation', update)
  flip.on('changeState', (e) => { if (e.data === 'read') update() })
  let t
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(update, 250) })
  update()

  btn('prev').addEventListener('click', () => flip.flipPrev())
  btn('next').addEventListener('click', () => flip.flipNext())
  btn('first').addEventListener('click', () => flip.turnToPage(0) || update())
  btn('last').addEventListener('click', () => flip.turnToPage(n - 1) || update())
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea, select') || zoom.open) return
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); flip.flipNext() }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); flip.flipPrev() }
    if (e.key === 'Home') { e.preventDefault(); flip.turnToPage(0); update() }
    if (e.key === 'End') { e.preventDefault(); flip.turnToPage(n - 1); update() }
  })

  // Full screen, where the browser allows it
  const fs = btn('full')
  if (stage.requestFullscreen) {
    fs.hidden = false
    fs.addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen()).catch(() => {}))
    document.addEventListener('fullscreenchange', () => {
      const on = !!document.fullscreenElement
      fs.setAttribute('aria-pressed', String(on))
      $('span', fs).textContent = on ? 'Exit full screen' : 'Full screen'
      setTimeout(update, 300)
    })
  }

  // Zoom: the open page(s) large, in a scrollable window, to read small print
  const zoom = $('.rd-zoom', root)
  const zin = $('.rd-zoom-in', zoom)
  btn('zoom').addEventListener('click', async () => {
    const at = flip.getCurrentPageIndex()
    const two = flip.getOrientation() === 'landscape' && at > 0 && at < n - 1
    zin.replaceChildren()
    zoom.showModal()
    const wide = Math.min(1800, Math.max(900, zoom.clientWidth * (window.devicePixelRatio || 1)))
    for (const i of two ? [at, at + 1] : [at]) {
      const page = await pdf.getPage(i + 1)
      const vp = page.getViewport({ scale: wide / page.getViewport({ scale: 1 }).width })
      const c = document.createElement('canvas')
      c.width = Math.floor(vp.width); c.height = Math.floor(vp.height)
      c.setAttribute('role', 'img'); c.setAttribute('aria-label', `Page ${i + 1}, enlarged`)
      zin.append(c)
      await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vp }).promise
    }
  })
  $('.rd-zoom-x', zoom).addEventListener('click', () => zoom.close())
  zoom.addEventListener('click', (e) => { if (e.target === zoom) zoom.close() })
  zoom.addEventListener('close', () => { zin.replaceChildren(); btn('zoom').focus() })
}

main().catch(failed)
