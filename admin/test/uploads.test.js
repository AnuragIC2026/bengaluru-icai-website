// Uploaded PDFs are made smaller when the tools are there, and kept as sent when they are not.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { savePdf, slugify } from '../src/uploads.js'

const optimizer = fileURLToPath(new URL('../../tools/optimize_files.py', import.meta.url))
const have = (cmd) => { try { execFileSync('which', [cmd], { stdio: 'ignore' }); return true } catch { return false } }
const tools = ['python3', 'qpdf', 'gs', 'pdftoppm', 'pdftotext'].every(have)

// A two page PDF with a big photo-like picture at 400 dpi: far more detail than a screen shows.
function bigPdf(dir) {
  const file = path.join(dir, 'big.pdf')
  execFileSync('python3', ['-c', `
from PIL import Image, ImageDraw
import random
random.seed(4)
pages = []
for p in range(2):
    im = Image.new('RGB', (3200, 4400), 'white')
    d = ImageDraw.Draw(im)
    for i in range(400):
        x, y, r = random.randrange(3200), random.randrange(4400), random.randrange(40, 300)
        d.ellipse((x - r, y - r, x + r, y + r), fill=(random.randrange(256), random.randrange(256), random.randrange(256)))
    pages.append(im)
pages[0].save(${JSON.stringify(file)}, 'PDF', resolution=400, save_all=True, append_images=pages[1:], quality=95)
`])
  return file
}

test('an uploaded PDF is made smaller and still opens', { skip: !tools && 'qpdf, ghostscript or poppler missing' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdfsmall-'))
  try {
    // The admin's uploads wait under names with no extension: the optimizer must not need one
    const src = path.join(dir, 'upload')
    fs.renameSync(bigPdf(dir), src)
    const media = path.join(dir, 'media')
    fs.mkdirSync(media)
    const r = await savePdf(src, media, { optimizer })
    assert.equal(r.before, fs.statSync(src).size)
    assert.ok(r.bytes < r.before * 0.9, `${r.bytes} should be well under ${r.before}`)
    const saved = path.join(media, r.name)
    assert.match(execFileSync('pdfinfo', [saved]).toString(), /Pages:\s+2/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('without the optimizer the PDF is saved exactly as sent', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdfsame-'))
  try {
    const src = path.join(dir, 'a.pdf')
    fs.writeFileSync(src, '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n')
    const r = await savePdf(src, dir)
    assert.deepEqual(fs.readFileSync(path.join(dir, r.name)), fs.readFileSync(src))
    // A broken optimizer path also keeps the original
    const r2 = await savePdf(src, dir, { optimizer: path.join(dir, 'missing.py'), tool: path.join(dir, 'missing.py'), details: { title: 'Kept as sent' } })
    assert.deepEqual(fs.readFileSync(path.join(dir, r2.name)), fs.readFileSync(src))
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('readable file names', () => {
  assert.equal(slugify('GST Workshop: Returns & ITC, Dec 2026'), 'gst-workshop-returns-and-itc-dec-2026')
  assert.equal(slugify('Café Résumé'), 'cafe-resume')
  assert.equal(slugify('हिंदी'), '')
  assert.equal(slugify('../../etc/passwd'), 'etc-passwd')
  const long = slugify('a very long title about the union budget and its effect on chartered accountants in practice')
  assert.ok(long.length <= 60 && !long.endsWith('-'), long)
})
