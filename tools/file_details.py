#!/usr/bin/env python3
"""Checks uploaded PowerPoint files, and writes the search details (title, summary, keywords)
into PDF and PowerPoint files, where Google, answer engines and PDF readers look for them.

Use:
  python3 tools/file_details.py check-pptx <file>
      exit 0 when the file is a plain PowerPoint; exit 3 and one line on stdout saying why not
  python3 tools/file_details.py write <in> <out> <details.json>
      details.json holds {"title": "", "summary": "", "keywords": ""}; empty ones are left alone

Needs: Python 3, and pikepdf for PDFs (Ubuntu: apt install python3-pikepdf).
"""
import json, os, re, shutil, subprocess, sys, zipfile
from xml.sax.saxutils import escape

MAX_FILES = 5000
MAX_UNPACKED = 600 * 2 ** 20


def check_pptx(path):
    """A .pptx is a zip of XML and pictures. Refuse anything that can run or carry another program."""
    try:
        z = zipfile.ZipFile(path)
    except zipfile.BadZipFile:
        return 'This is not a PowerPoint (.pptx) file.'
    with z:
        infos = z.infolist()
        names = [i.filename for i in infos]
        if '[Content_Types].xml' not in names or 'ppt/presentation.xml' not in names:
            return 'This is not a PowerPoint (.pptx) file. Old .ppt files: open them and save as .pptx or PDF.'
        if len(infos) > MAX_FILES or sum(i.file_size for i in infos) > MAX_UNPACKED:
            return 'This PowerPoint unpacks to something far too big, so it was refused.'
        for n in names:
            low = n.lower()
            if n.startswith('/') or '..' in n.split('/') or '\\' in n:
                return 'This file has odd paths inside it, so it was refused.'
            printer = low.startswith('ppt/printersettings/') and low.endswith('.bin')   # PowerPoint adds these itself
            risky = low.endswith(('.bin', '.exe', '.dll', '.js', '.vbs', '.bat', '.cmd', '.ps1', '.scr', '.hta', '.jar', '.xlsm', '.docm', '.pptm', '.xlsb'))
            if 'vbaproject' in low or low.startswith('ppt/activex/'):
                return 'This PowerPoint has macros or ActiveX controls, so it was refused. Save it as PDF, or copy the slides into a new presentation.'
            if risky and not printer:
                return 'This PowerPoint has another file or program embedded in it (an inserted object), so it was refused. Save it as PDF, or remove the inserted object and try again.'
        types = z.read('[Content_Types].xml').decode('utf-8', 'replace').lower()
        if 'macroenabled' in types or 'vbaproject' in types:
            return 'This PowerPoint has macros, so it was refused. Save it as a plain .pptx or as PDF.'
        for n in names:
            if n.endswith('.rels'):
                rels = z.read(n).decode('utf-8', 'replace')
                for rel in re.findall(r'<Relationship\b[^>]*>', rels):
                    if 'TargetMode="External"' not in rel:
                        continue
                    t = (re.search(r'Target="([^"]*)"', rel) or [None, ''])[1].strip()
                    # A chart linked to the author's own Excel file only makes PowerPoint ask "update links?". Allowed.
                    if n.startswith('ppt/charts/_rels/') and '/oleObject"' in rel:
                        continue
                    if re.match(r'(?i)(javascript|vbscript|data|file|ms-\w+):|\\\\', t):
                        return 'This PowerPoint has a link that would run something or open a file on the reader\'s computer, so it was refused.'
    return ''


def clean(t, n):
    t = re.sub(r'[\x00-\x08\x0b-\x1f\x7f]', '', str(t or '')).strip()
    return t[:n]


def write_pdf(src, dst, d):
    import pikepdf
    with pikepdf.open(src) as pdf:
        if '/Info' not in pdf.trailer:
            pdf.trailer.Info = pdf.make_indirect(pikepdf.Dictionary())
        with pdf.open_metadata(set_pikepdf_as_editor=False) as m:
            if d['title']:
                m['dc:title'] = d['title']
            if d['summary']:
                m['dc:description'] = d['summary']
            if d['keywords']:
                m['pdf:Keywords'] = d['keywords']
                m['dc:subject'] = [k.strip() for k in d['keywords'].split(',') if k.strip()]
        # The Info dictionary too, for readers that only look there
        if d['title']:
            pdf.docinfo['/Title'] = d['title']
        if d['summary']:
            pdf.docinfo['/Subject'] = d['summary']
        if d['keywords']:
            pdf.docinfo['/Keywords'] = d['keywords']
        # Show the title, not the file name, in the browser tab
        if d['title']:
            pdf.Root.ViewerPreferences = pdf.Root.get('/ViewerPreferences', pikepdf.Dictionary())
            pdf.Root.ViewerPreferences.DisplayDocTitle = True
        pages = len(pdf.pages)
        # Object streams as they came (the optimizer already packed them); linearized so it opens page by page.
        # A file that needed repairing on the way in is saved plain, because a linearized copy of it can come out damaged.
        for lin in (True, False):
            pdf.save(dst, linearize=lin, compress_streams=True)
            if sound(dst):
                break
        else:
            raise SystemExit('the written file did not pass the check')
    with pikepdf.open(dst) as check:
        if len(check.pages) != pages or (d['title'] and str(check.docinfo.get('/Title', '')) != d['title']):
            raise SystemExit('the written file did not read back the same')


def sound(path):
    """qpdf finds no damage at all (exit 0). Without qpdf, pikepdf opening it has to do."""
    if shutil.which('qpdf'):
        return subprocess.run(['qpdf', '--check', path], capture_output=True, timeout=120).returncode == 0
    return True


def write_pptx(src, dst, d):
    core_name = 'docProps/core.xml'
    tags = [('dc:title', d['title']), ('dc:description', d['summary']), ('cp:keywords', d['keywords']), ('dc:subject', d['summary'][:255])]
    with zipfile.ZipFile(src) as zin, zipfile.ZipFile(dst + '.part', 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as zout:
        names = zin.namelist()
        core = zin.read(core_name).decode('utf-8') if core_name in names else None
        if core is None:
            core = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" '
                    'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" '
                    'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"></cp:coreProperties>')
        for tag, val in tags:
            if not val:
                continue
            node = f'<{tag}>{escape(val)}</{tag}>'
            pat = re.compile(rf'<{tag}\s*/>|<{tag}>.*?</{tag}>', re.S)
            core = pat.sub(node, core, count=1) if pat.search(core) else core.replace('</cp:coreProperties>', node + '</cp:coreProperties>')
        for info in zin.infolist():
            data = core.encode('utf-8') if info.filename == core_name else zin.read(info.filename)
            zout.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
        if core_name not in names:
            zout.writestr(core_name, core.encode('utf-8'))
    if core_name not in names:
        # A new core.xml needs its entry in the content types and the package relations
        tmp = dst + '.part'
        fix = dst + '.fix'
        with zipfile.ZipFile(tmp) as zin, zipfile.ZipFile(fix, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as zout:
            for info in zin.infolist():
                data = zin.read(info.filename)
                if info.filename == '[Content_Types].xml' and b'/docProps/core.xml' not in data:
                    data = data.replace(b'</Types>', b'<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>')
                if info.filename == '_rels/.rels' and b'docProps/core.xml' not in data:
                    data = data.replace(b'</Relationships>', b'<Relationship Id="rIdCore1" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>')
                zout.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
        os.replace(fix, tmp)
    os.replace(dst + '.part', dst)


def main():
    a = sys.argv[1:]
    if len(a) == 2 and a[0] == 'check-pptx':
        why = check_pptx(a[1])
        if why:
            print(why)
            sys.exit(3)
        return
    if len(a) == 4 and a[0] == 'write':
        src, dst = a[1], a[2]
        raw = json.load(open(a[3], encoding='utf-8'))
        d = {'title': clean(raw.get('title'), 200), 'summary': clean(raw.get('summary'), 300), 'keywords': clean(raw.get('keywords'), 200)}
        with open(src, 'rb') as f:
            head = f.read(5)
        if not any(d.values()):
            shutil.copyfile(src, dst)
        elif head == b'%PDF-':
            write_pdf(src, dst, d)
        elif head.startswith(b'PK'):
            write_pptx(src, dst, d)
        else:
            sys.exit(2)
        return
    print(__doc__)
    sys.exit(2)


if __name__ == '__main__':
    main()
