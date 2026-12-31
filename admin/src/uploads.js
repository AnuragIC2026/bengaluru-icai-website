// Uploads: pictures (drawn again from scratch as WebP, which drops anything hidden in the file and makes
// them small), PDFs and PowerPoint files (checked, then made smaller when that does not change how they look).
// Nothing else is accepted, nothing in this folder is ever run, and every name gets a random part.
//
// Search details are optional: a readable file name, and for PDFs and PowerPoints a title, a summary and
// keywords written into the file itself (where Google and PDF readers look). Pictures get theirs as XMP.
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import sharp from 'sharp'

const run = promisify(execFile)
const bad = (message) => Object.assign(new Error(message), { status: 400 })
const later = (message) => Object.assign(new Error(message), { status: 503 })

// "GST Workshop: Returns & Notices 2026" becomes "gst-workshop-returns-notices-2026"
export function slugify(t) {
  const s = String(t ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  if (s.length <= 60) return s
  const cut = s.slice(0, 61)
  return (cut.includes('-') ? cut.slice(0, cut.lastIndexOf('-')) : cut.slice(0, 60)).replace(/-+$/, '')
}

// Random part always, so names never clash and old addresses are never reused.
export function newName(slug, ext) {
  const s = slugify(slug)
  return s ? `${s}-${crypto.randomBytes(4).toString('hex')}.${ext}` : `${crypto.randomBytes(12).toString('hex')}.${ext}`
}

const xmlText = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
function pictureXmp({ alt = '', title = '', keywords = '' }) {
  if (!alt && !title && !keywords) return ''
  const words = keywords.split(',').map((k) => k.trim()).filter(Boolean)
  return `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">`
    + `<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:Iptc4xmpCore="http://iptc.org/std/Iptc4xmpCore/1.0/xmlns/">`
    + (title ? `<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${xmlText(title)}</rdf:li></rdf:Alt></dc:title>` : '')
    + (alt ? `<dc:description><rdf:Alt><rdf:li xml:lang="x-default">${xmlText(alt)}</rdf:li></rdf:Alt></dc:description><Iptc4xmpCore:AltTextAccessibility><rdf:Alt><rdf:li xml:lang="x-default">${xmlText(alt)}</rdf:li></rdf:Alt></Iptc4xmpCore:AltTextAccessibility>` : '')
    + (words.length ? `<dc:subject><rdf:Bag>${words.map((k) => `<rdf:li>${xmlText(k)}</rdf:li>`).join('')}</rdf:Bag></dc:subject>` : '')
    + '</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>'
}

export async function savePicture(tmp, dir, size = 1400, details = {}) {
  const opts = { limitInputPixels: 80_000_000, failOn: 'error' }
  let out
  try {
    const meta = await sharp(tmp, opts).metadata()
    if (!['jpeg', 'png', 'webp'].includes(meta.format)) throw new Error('format')
    let img = sharp(tmp, opts).rotate().resize({ width: size, height: size * 2, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' })
    const xmp = pictureXmp(details)
    if (xmp) img = img.withXmp(xmp)
    out = await img.webp({ quality: 84 }).toBuffer({ resolveWithObject: true })
  } catch {
    throw bad('That file could not be read as a picture. Use a JPG, PNG or WebP file.')
  }
  const before = (await fs.stat(tmp)).size
  const name = newName(details.slug, 'webp')
  await fs.writeFile(path.join(dir, name), out.data, { mode: 0o644 })
  return { name, bytes: out.data.length, before, image: { src: `media/${name}`, w: out.info.width, h: out.info.height } }
}

// One heavy job at a time, at low priority, so the website and portal on the same server stay quick.
let queue = Promise.resolve()
function inTurn(fn) {
  const job = queue.then(fn)
  queue = job.catch(() => {})
  return job
}
const python = (args, timeout) => (process.platform === 'linux' ? run('nice', ['-n', '10', 'python3', ...args], { timeout, maxBuffer: 2 ** 20 }) : run('python3', args, { timeout, maxBuffer: 2 ** 20 }))
const looksWhole = (buf, kind) => (kind === 'pdf' ? buf.subarray(0, 5).toString('latin1') === '%PDF-' && buf.subarray(-2048).includes('%%EOF') : buf.subarray(0, 4).toString('latin1') === 'PK\u0003\u0004')

// Runs one step (tools/optimize_files.py or tools/file_details.py) on a copy. If anything goes wrong, or the
// result looks broken, the file goes on as it was: a step that fails never loses the upload.
async function step(tmp, buf, kind, args, { smaller = false } = {}) {
  const src = `${tmp}.in.${kind}`
  const out = `${tmp}.out.${kind}`
  try {
    await fs.writeFile(src, buf)
    await python([...args(src, out)], 360_000)
    const next = await fs.readFile(out)
    if (!looksWhole(next, kind) || (smaller && next.length > buf.length)) return buf
    return next
  } catch {
    return buf
  } finally {
    await fs.rm(src, { force: true })
    await fs.rm(out, { force: true })
  }
}

async function scan(tmp, clamscan) {
  if (!clamscan) return
  try {
    await run(clamscan, ['--no-summary', '--fdpass', tmp].filter((a) => a !== '--fdpass' || /clamdscan/.test(clamscan)), { timeout: 120_000 })
  } catch (e) {
    if (e.code === 1) throw bad('The virus scanner stopped this file.')
    throw later('The virus scanner did not answer. Please try again in a few minutes.')
  }
}

// Makes the file smaller, then writes the title, summary and keywords into it.
async function finish(tmp, buf, kind, { optimizer = '', tool = '', details = {} }) {
  return inTurn(async () => {
    let out = optimizer ? await step(tmp, buf, kind, (a, b) => [optimizer, a, b], { smaller: true }) : buf
    const words = { title: details.title || '', summary: details.summary || '', keywords: details.keywords || '' }
    if (tool && (words.title || words.summary || words.keywords)) {
      const json = `${tmp}.details.json`
      try {
        await fs.writeFile(json, JSON.stringify(words))
        out = await step(tmp, out, kind, (a, b) => [tool, 'write', a, b, json])
      } finally {
        await fs.rm(json, { force: true })
      }
    }
    return out
  })
}

export async function savePdf(tmp, dir, { clamscan = '', optimizer = '', tool = '', details = {} } = {}) {
  let buf = await fs.readFile(tmp)
  if (!looksWhole(buf, 'pdf')) throw bad('That is not a complete PDF file. Save it as a PDF and try again.')
  // A quick look first. "#4a" style spellings of the same words are undone. This alone is not enough: names
  // packed inside compressed object streams do not show here, so the full check below always runs too.
  const raw = buf.toString('latin1').replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
  if (/\/(JavaScript|JS|Launch|RichMedia)\b(?![\w-])/.test(raw.replace(/stream\r?\n[\s\S]*?endstream/g, ''))) throw bad('This PDF has scripts inside it, so it was refused. Print it to a new PDF and upload that one.')
  // The full check opens the PDF and looks at every object in it. If it cannot run, the upload is refused:
  // a PDF that was not checked never goes on the website.
  if (!tool) throw later('PDF checking is not set up on this server yet.')
  let removed = ''
  const verdict = async (file) => {
    try {
      await run('python3', [tool, 'check-pdf', file], { timeout: 180_000, maxBuffer: 2 ** 20 })
      return 0
    } catch (e) {
      if (e.code === 3) throw bad(String(e.stdout).trim() || 'This PDF was refused.')
      if (e.code === 4) return 4
      throw later('The PDF could not be checked. Please try again in a few minutes.')
    }
  }
  if ((await verdict(tmp)) === 4) {
    // Attached files (often a chart's Excel sheet from Word) are taken out, then the result is checked again
    const out = `${tmp}.stripped`
    try {
      await run('python3', [tool, 'strip-pdf', tmp, out], { timeout: 180_000, maxBuffer: 2 ** 20 })
      if ((await verdict(out)) !== 0) throw bad('This PDF has files attached inside it that could not be taken out. Print it to a new PDF and upload that one.')
      buf = await fs.readFile(out)
      removed = 'attached files'   // or links to files on someone's computer
    } catch (e) {
      if (e.status) throw e
      throw later('The PDF could not be cleaned. Please try again in a few minutes.')
    } finally {
      await fs.rm(out, { force: true })
    }
  }
  await scan(tmp, clamscan)
  const out = await finish(tmp, buf, 'pdf', { optimizer, tool, details })
  const name = newName(details.slug, 'pdf')
  await fs.writeFile(path.join(dir, name), out, { mode: 0o644 })
  return { name, bytes: out.length, before: (await fs.stat(tmp)).size, link: `media/${name}`, removed }
}

// PowerPoint (.pptx) only: the old .ppt and the macro kinds (.pptm, .ppsm) are refused.
export async function savePptx(tmp, dir, { clamscan = '', optimizer = '', tool = '', details = {} } = {}) {
  const buf = await fs.readFile(tmp)
  if (!looksWhole(buf, 'pptx')) throw bad('That is not a PowerPoint (.pptx) file. Old .ppt files: open them and save as .pptx or PDF.')
  if (!tool) throw later('PowerPoint uploads are not set up on this server yet.')
  try {
    await run('python3', [tool, 'check-pptx', tmp], { timeout: 120_000, maxBuffer: 2 ** 20 })
  } catch (e) {
    if (e.code === 3) throw bad(String(e.stdout).trim() || 'This PowerPoint was refused.')
    throw later('The PowerPoint could not be checked. Please try again in a few minutes.')
  }
  await scan(tmp, clamscan)
  const out = await finish(tmp, buf, 'pptx', { optimizer, tool, details })
  const name = newName(details.slug, 'pptx')
  await fs.writeFile(path.join(dir, name), out, { mode: 0o644 })
  return { name, bytes: out.length, before: buf.length, link: `media/${name}` }
}
