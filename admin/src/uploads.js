// Uploads: pictures (drawn again from scratch as WebP, which drops anything hidden in the file and makes
// them small) and PDFs (checked, then made smaller when that does not change how they look).
// Nothing else is accepted, names are random, and nothing in this folder is ever run.
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import sharp from 'sharp'

const run = promisify(execFile)
const bad = (message) => Object.assign(new Error(message), { status: 400 })

export async function savePicture(tmp, dir, size = 1400) {
  const opts = { limitInputPixels: 80_000_000, failOn: 'error' }
  let out
  try {
    const meta = await sharp(tmp, opts).metadata()
    if (!['jpeg', 'png', 'webp'].includes(meta.format)) throw new Error('format')
    out = await sharp(tmp, opts).rotate().resize({ width: size, height: size * 2, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).webp({ quality: 84 }).toBuffer({ resolveWithObject: true })
  } catch {
    throw bad('That file could not be read as a picture. Use a JPG, PNG or WebP file.')
  }
  const name = `${crypto.randomBytes(12).toString('hex')}.webp`
  await fs.writeFile(path.join(dir, name), out.data, { mode: 0o644 })
  return { name, bytes: out.data.length, image: { src: `media/${name}`, w: out.info.width, h: out.info.height } }
}

// Makes the PDF smaller and quick to open (tools/optimize_files.py: qpdf, Ghostscript, a page by page
// check that it still looks the same). If anything goes wrong, the PDF is kept as it was sent.
// One at a time, at low priority, so the website and portal on the same server stay quick.
let queue = Promise.resolve()
function smallerPdf(tmp, buf, optimizer) {
  const job = queue.then(() => shrink(tmp, buf, optimizer))
  queue = job.catch(() => {})
  return job
}
async function shrink(tmp, buf, optimizer) {
  if (!optimizer) return buf
  const out = `${tmp}.small.pdf`
  try {
    const nice = process.platform === 'linux' ? ['nice', ['-n', '10', 'python3', optimizer, tmp, out]] : ['python3', [optimizer, tmp, out]]
    await run(nice[0], nice[1], { timeout: 360_000, maxBuffer: 2 ** 20 })
    const small = await fs.readFile(out)
    const ok = small.subarray(0, 5).toString('latin1') === '%PDF-' && small.subarray(-2048).includes('%%EOF')
    return ok && small.length <= buf.length ? small : buf
  } catch {
    return buf
  } finally {
    await fs.rm(out, { force: true })
  }
}

export async function savePdf(tmp, dir, clamscan, optimizer = '') {
  const buf = await fs.readFile(tmp)
  if (buf.subarray(0, 5).toString('latin1') !== '%PDF-' || !buf.subarray(-2048).includes('%%EOF')) throw bad('That is not a complete PDF file. Save it as a PDF and try again.')
  // Newsletters and reports never need these. "#4a" style spellings of the same words are undone first.
  const raw = buf.toString('latin1').replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
  if (/\/(JavaScript|JS|Launch|EmbeddedFile|RichMedia)\b(?![\w-])/.test(raw.replace(/stream\r?\n[\s\S]*?endstream/g, ''))) throw bad('This PDF has scripts or files hidden inside it, so it was refused. Print it to a new PDF and upload that one.')
  if (clamscan) {
    try {
      await run(clamscan, ['--no-summary', '--fdpass', tmp].filter((a) => a !== '--fdpass' || /clamdscan/.test(clamscan)), { timeout: 120_000 })
    } catch (e) {
      if (e.code === 1) throw bad('The virus scanner stopped this file.')
      throw Object.assign(new Error('The virus scanner did not answer. Please try again in a few minutes.'), { status: 503 })
    }
  }
  const small = await smallerPdf(tmp, buf, optimizer)
  const name = `${crypto.randomBytes(12).toString('hex')}.pdf`
  await fs.writeFile(path.join(dir, name), small, { mode: 0o644 })
  return { name, bytes: small.length, before: buf.length, link: `media/${name}` }
}
