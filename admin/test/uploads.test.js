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
const tool = fileURLToPath(new URL('../../tools/file_details.py', import.meta.url))
const pikepdf = (() => { try { execFileSync('python3', ['-c', 'import pikepdf']); return true } catch { return false } })()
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
    const r = await savePdf(src, media, { optimizer, tool })
    assert.equal(r.before, fs.statSync(src).size)
    assert.ok(r.bytes < r.before * 0.9, `${r.bytes} should be well under ${r.before}`)
    const saved = path.join(media, r.name)
    assert.match(execFileSync('pdfinfo', [saved]).toString(), /Pages:\s+2/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// Makes a one page PDF and lets pikepdf add something to it. kind: the trick to try.
function trickPdf(dir, kind) {
  const file = path.join(dir, `${kind}.pdf`)
  execFileSync('python3', ['-c', `
import io, sys, pikepdf
from PIL import Image
b = io.BytesIO(); Image.new('RGB', (300, 400), 'white').save(b, 'PDF')
pdf = pikepdf.open(io.BytesIO(b.getvalue()))
kind = sys.argv[2]
D, N = pikepdf.Dictionary, pikepdf.Name
if kind == 'js':
    pdf.Root.OpenAction = pdf.make_indirect(D(Type=N.Action, S=N.JavaScript, JS=pikepdf.String('app.alert(1)')))
if kind == 'launch':
    pdf.pages[0].obj.AA = D(O=pdf.make_indirect(D(S=N.Launch, F=pikepdf.String('cmd.exe'))))
if kind == 'jslink':
    pdf.pages[0].obj.Annots = pikepdf.Array([pdf.make_indirect(D(Type=N.Annot, Subtype=N.Link, Rect=[0, 0, 50, 50], A=D(S=N.URI, URI=pikepdf.String('javascript:alert(1)'))))])
if kind == 'filelink':
    pdf.pages[0].obj.Annots = pikepdf.Array([pdf.make_indirect(D(Type=N.Annot, Subtype=N.Link, Rect=[0, 0, 50, 50], A=D(S=N.URI, URI=pikepdf.String('file:///C:/Users/Saurabh/Desktop/Media1.mp4'))))])
if kind == 'attached':
    pdf.attachments['notes.xls'] = pikepdf.AttachedFileSpec(pdf, b'not really excel', filename='notes.xls')
if kind == 'c2pa':
    ef = pdf.make_stream(b'c2pa data'); ef.Type = N.EmbeddedFile; ef.Subtype = N('/application/x-c2pa-manifest-store')
    pdf.Root.AF = pikepdf.Array([pdf.make_indirect(D(Type=N.Filespec, F=pikepdf.String('x.c2pa'), AFRelationship=N.C2PA_Manifest, EF=D(F=ef)))])
# Packed into object streams, as most PDFs made since 2010 are: a plain text search cannot see inside
pdf.save(sys.argv[1], object_stream_mode=pikepdf.ObjectStreamMode.generate)
`, file, kind])
  return file
}

test('a PDF is saved as sent when there is nothing to change, and refused when it cannot be checked', { skip: !pikepdf && 'pikepdf missing' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdfsame-'))
  try {
    const src = trickPdf(dir, 'plain')
    const r = await savePdf(src, dir, { tool })
    assert.deepEqual(fs.readFileSync(path.join(dir, r.name)), fs.readFileSync(src))
    // A broken optimizer path also keeps the original
    const r2 = await savePdf(src, dir, { optimizer: path.join(dir, 'missing.py'), tool })
    assert.deepEqual(fs.readFileSync(path.join(dir, r2.name)), fs.readFileSync(src))
    // No checker, no upload: an unchecked PDF never reaches the website
    await assert.rejects(savePdf(src, dir), { status: 503 })
    await assert.rejects(savePdf(src, dir, { tool: path.join(dir, 'missing.py') }), { status: 503 })
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('PDFs with scripts or programs are refused, attached files are taken out', { skip: !pikepdf && 'pikepdf missing' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdfbad-'))
  try {
    for (const [kind, why] of [['js', /scripts/], ['launch', /runs something/], ['jslink', /link/]]) {
      const src = trickPdf(dir, kind)
      assert.ok(!fs.readFileSync(src, 'latin1').includes(kind === 'jslink' ? 'javascript:' : kind === 'js' ? '/JavaScript' : '/Launch'), 'hidden from a text search')
      await assert.rejects(savePdf(src, dir, { tool }), (e) => e.status === 400 && why.test(e.message), kind)
    }
    const r = await savePdf(trickPdf(dir, 'attached'), dir, { tool })
    assert.equal(r.removed, 'attached files')
    const left = execFileSync('python3', ['-c', 'import sys, pikepdf; print(len(pikepdf.open(sys.argv[1]).attachments))', path.join(dir, r.name)]).toString().trim()
    assert.equal(left, '0')
    // A link to a file on the author's computer is emptied, not refused: in old newsletters these are slips
    const f = await savePdf(trickPdf(dir, 'filelink'), dir, { tool })
    assert.equal(f.removed, 'attached files')
    assert.ok(!execFileSync('python3', ['-c', 'import sys, pikepdf; p = pikepdf.open(sys.argv[1]); print(repr(p.pages[0].Annots[0].A.URI))', path.join(dir, f.name)]).toString().includes('Users'))
    // Content Credentials (C2PA) from Adobe and Canva exports are a signed record, not a program: kept
    assert.equal((await savePdf(trickPdf(dir, 'c2pa'), dir, { tool })).removed, '')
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
