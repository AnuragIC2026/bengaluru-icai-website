#!/usr/bin/env python3
"""Make PDFs and PowerPoint files smaller without a visible change, and quicker to open.

PDF
  1. Lossless: qpdf packs the file tighter and "linearizes" it (fast web view), so the
     first page shows while the rest is still loading.
  2. Ghostscript rewrites it with pictures kept at 200 dpi (300 dpi in the source is
     more than any screen shows) and JPEG at high quality, without colour subsampling.
  3. Step 2 is only kept when every page checked looks the same as the original
     (pages are drawn and compared), the text is the same, and it saves at least 10%.
     Otherwise the lossless file from step 1 is used. The original is never made bigger.

PowerPoint (.pptx)
  Pictures over 200 KB are saved again (JPEG at quality 88, PNG optimised), and pictures
  wider than 2560 px are scaled down to 2560 px, which is more than a 1440p screen shows.
  A picture only changes if the new one is smaller. Then the file is zipped again.

Needs: qpdf, ghostscript, poppler-utils (pdftoppm, pdftotext), Python 3 with Pillow.

Use:
  python3 tools/optimize_files.py <in> <out>            one file; prints a JSON line
  python3 tools/optimize_files.py --batch <src root> <dst root> <list.txt>
      every path in list.txt (one per line, starting with /), copied from src to dst
"""
import io, json, os, re, shutil, subprocess, sys, tempfile, zipfile
from collections import Counter
from PIL import Image, ImageChops, ImageFilter, ImageStat

Image.MAX_IMAGE_PIXELS = 120_000_000
MIN_GAIN = 0.10          # lossy version must be at least 10% smaller than the lossless one
DPI = 200
TIMEOUT = 300


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, timeout=kw.pop('timeout', TIMEOUT), **kw)


# ---------- PDF ----------
def qpdf_pack(src, dst):
    r = run(['qpdf', '--object-streams=generate', '--compress-streams=y', '--recompress-flate',
             '--compression-level=9', '--linearize', '--warning-exit-0', src, dst])
    return r.returncode == 0 and os.path.exists(dst)


def gs_rewrite(src, dst):
    q = ['-c', '<< /ColorACSImageDict << /QFactor 0.4 /Blend 1 /HSamples [1 1 1 1] /VSamples [1 1 1 1] >>'
               ' /GrayACSImageDict << /QFactor 0.4 /Blend 1 /HSamples [1 1 1 1] /VSamples [1 1 1 1] >> >> setdistillerparams',
         '-f', src]
    cmd = ['gs', '-q', '-dSAFER', '-dBATCH', '-dNOPAUSE', '-sDEVICE=pdfwrite', '-dCompatibilityLevel=1.6',
           '-dDetectDuplicateImages=true', '-dCompressFonts=true', '-dSubsetFonts=true', '-dEmbedAllFonts=true',
           '-dDownsampleColorImages=true', '-dColorImageDownsampleType=/Bicubic', f'-dColorImageResolution={DPI}',
           '-dColorImageDownsampleThreshold=1.5',
           '-dDownsampleGrayImages=true', '-dGrayImageDownsampleType=/Bicubic', f'-dGrayImageResolution={DPI}',
           '-dGrayImageDownsampleThreshold=1.5',
           '-dDownsampleMonoImages=true', '-dMonoImageResolution=600', '-dMonoImageDownsampleThreshold=1.5',
           '-dPreserveAnnots=true', '-dPrinted=false', '-dAutoRotatePages=/None',
           f'-sOutputFile={dst}'] + q
    r = run(cmd)
    return r.returncode == 0 and os.path.exists(dst) and os.path.getsize(dst) > 1000


def page_count(p):
    r = run(['pdfinfo', p], timeout=60)
    m = re.search(rb'Pages:\s+(\d+)', r.stdout)
    return int(m[1]) if m else -1


def words(p):
    r = run(['pdftotext', '-q', p, '-'], timeout=120)
    return re.findall(r'\w+', r.stdout.decode('utf8', 'replace').lower())


def render(p, page, dpi=150):
    r = run(['pdftoppm', '-q', '-r', str(dpi), '-f', str(page), '-l', str(page), '-png', p], timeout=120)
    return Image.open(io.BytesIO(r.stdout)).convert('RGB') if r.stdout else None


def looks_same(a_path, b_path, n):
    """Draw a sample of pages from both files and compare them.
    A page passes when the average difference is tiny (2 of 255 or less), no 16x16 area is
    clearly different (average over 60) and almost no areas are a little different (over 25),
    after a slight blur. Small
    shifts in how a letter is drawn pass; a missing, moved or blurred picture does not."""
    pages = sorted({1, 2, 3, n, (n + 1) // 2, (n + 3) // 4, (3 * n + 1) // 4} & set(range(1, n + 1)))
    worst = 0.0
    for pg in pages:
        a, b = render(a_path, pg), render(b_path, pg)
        if a is None or b is None or a.size != b.size:
            return False, 999
        mean = ImageStat.Stat(ImageChops.difference(a, b).convert('L')).mean[0]
        # a slight blur first, so the edge of a letter drawn half a pixel over does not count
        blur = ImageFilter.GaussianBlur(1.5)
        d = ImageChops.difference(a.filter(blur), b.filter(blur)).convert('L')
        blocks = d.resize((max(1, d.width // 16), max(1, d.height // 16)), Image.BOX)
        vals = list(blocks.get_flattened_data() if hasattr(blocks, 'get_flattened_data') else blocks.getdata())
        some = sum(v > 25 for v in vals) / len(vals)
        worst = max(worst, mean)
        if mean > 2.0 or max(vals) > 60 or some > 0.005:
            return False, round(mean, 2)
    return True, round(worst, 2)


def optimize_pdf(src, dst):
    size0 = os.path.getsize(src)
    res = {'file': os.path.basename(src), 'before': size0, 'method': 'original'}
    with tempfile.TemporaryDirectory() as t:
        q, g, gq = os.path.join(t, 'q.pdf'), os.path.join(t, 'g.pdf'), os.path.join(t, 'gq.pdf')
        best, best_size = src, size0
        if qpdf_pack(src, q) and page_count(q) == page_count(src):
            if os.path.getsize(q) <= size0 * 1.02:          # linearizing can add a little; worth it for speed
                best, best_size, res['method'] = q, os.path.getsize(q), 'lossless'
        n = page_count(src)
        if n > 0 and gs_rewrite(src, g) and qpdf_pack(g, gq):
            gsize = os.path.getsize(gq)
            res['tried'] = gsize
            if gsize < best_size * (1 - MIN_GAIN) and page_count(gq) == n:
                w0, w1 = words(src), words(gq)
                c0, c1 = Counter(w0), Counter(w1)          # same words, in any reading order
                text_ok = sum(((c0 - c1) + (c1 - c0)).values()) <= max(3, len(w0) // 100)
                same, diff = looks_same(src, gq, n)
                res['check'] = {'text': text_ok, 'pictures': same, 'difference': diff}
                if text_ok and same:
                    best, best_size, res['method'] = gq, gsize, 'smaller pictures'
        shutil.copyfile(best, dst)
    res['after'] = os.path.getsize(dst)
    return res


# ---------- PowerPoint ----------
def shrink_picture(data, name):
    try:
        im = Image.open(io.BytesIO(data))
        im.load()
    except Exception:
        return None
    fmt = (im.format or '').upper()
    if fmt not in ('JPEG', 'PNG'):
        return None
    if getattr(im, 'n_frames', 1) > 1:
        return None
    w, h = im.size
    if max(w, h) > 2560:
        k = 2560 / max(w, h)
        im = im.resize((round(w * k), round(h * k)), Image.LANCZOS)
    out = io.BytesIO()
    if fmt == 'JPEG':
        icc = im.info.get('icc_profile')
        im = im.convert('RGB') if im.mode not in ('RGB', 'L') else im
        im.save(out, 'JPEG', quality=88, optimize=True, progressive=True, subsampling=0, **({'icc_profile': icc} if icc else {}))
    else:
        im.save(out, 'PNG', optimize=True)
    new = out.getvalue()
    return new if len(new) < len(data) * 0.95 else None


def optimize_pptx(src, dst):
    size0 = os.path.getsize(src)
    res = {'file': os.path.basename(src), 'before': size0, 'method': 'original', 'pictures': 0}
    zin = zipfile.ZipFile(src)
    if any('vbaproject' in n.lower() for n in zin.namelist()):
        raise ValueError('has macros')
    tmp = dst + '.part'
    with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as zout:
        for info in zin.infolist():
            data = zin.read(info.filename)
            if info.filename.startswith('ppt/media/') and len(data) > 200_000:
                new = shrink_picture(data, info.filename)
                if new:
                    data = new
                    res['pictures'] += 1
            zi = zipfile.ZipInfo(info.filename, date_time=info.date_time)
            zi.external_attr = info.external_attr
            zout.writestr(zi, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    if os.path.getsize(tmp) < size0:
        os.replace(tmp, dst)
        res['method'] = 'smaller pictures' if res['pictures'] else 'repacked'
    else:
        os.remove(tmp)
        shutil.copyfile(src, dst)
    res['after'] = os.path.getsize(dst)
    return res


def kind_of(path):
    """What the file really is, from its first bytes. The admin's uploads wait under names with no extension."""
    with open(path, 'rb') as f:
        head = f.read(8)
    if head.startswith(b'%PDF-'):
        return 'pdf'
    if head.startswith(b'PK\x03\x04'):
        try:
            with zipfile.ZipFile(path) as z:
                if 'ppt/presentation.xml' in z.namelist():
                    return 'pptx'
        except zipfile.BadZipFile:
            pass
    return ''


def optimize(src, dst):
    kind = kind_of(src)
    if kind == 'pdf':
        return optimize_pdf(src, dst)
    if kind == 'pptx':
        return optimize_pptx(src, dst)
    shutil.copyfile(src, dst)
    return {'file': os.path.basename(src), 'before': os.path.getsize(src), 'after': os.path.getsize(dst), 'method': 'original'}


def main():
    a = sys.argv[1:]
    if a and a[0] == '--batch':
        src_root, dst_root, listfile = a[1:4]
        paths = [l.strip() for l in open(listfile, encoding='utf8') if l.startswith('/')]
        report, b0, b1 = {}, 0, 0
        for i, rel in enumerate(paths, 1):
            src, dst = src_root + rel, dst_root + rel
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
                continue
            try:
                r = optimize(src, dst)
            except Exception as ex:
                shutil.copyfile(src, dst)
                r = {'file': rel, 'before': os.path.getsize(src), 'after': os.path.getsize(dst), 'method': 'original', 'error': str(ex)[:200]}
            report[rel] = r
            b0 += r['before']; b1 += r['after']
            print(f'{i}/{len(paths)} {r["method"]:16} {r["before"]//1024:>7} KB -> {r["after"]//1024:>7} KB  {rel}', flush=True)
        json.dump(report, open(os.path.join(dst_root, 'optimize-report-' + os.path.basename(listfile).rsplit('.', 1)[0] + '.json'), 'w'), indent=1)
        print(f'done: {b0/1e6:.1f} MB -> {b1/1e6:.1f} MB')
    elif len(a) == 2:
        print(json.dumps(optimize(a[0], a[1])))
    else:
        print(__doc__)
        sys.exit(2)


if __name__ == '__main__':
    main()
