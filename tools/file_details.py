#!/usr/bin/env python3
"""Checks uploaded PowerPoint files, and writes the search details (title, summary, keywords)
into PDF and PowerPoint files, where Google, answer engines and PDF readers look for them.

Use:
  python3 tools/file_details.py check-pdf <file>
      exit 0 when the PDF holds nothing that can run; exit 3 and one line on stdout saying why not;
      exit 4 when it only has attached files or links to local files, which strip-pdf takes out
  python3 tools/file_details.py strip-pdf <in> <out>
      takes attached files out of a PDF (Content Credentials, C2PA, stay: they are only a signed record of who made it)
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


# PDF actions that run code, open other files or programs, or send data somewhere
BAD_ACTIONS = {'/JavaScript', '/Launch', '/ImportData', '/SubmitForm', '/GoToE', '/GoToR', '/Rendition', '/RichMediaExecute', '/Movie', '/Sound', '/GoTo3DView'}
BAD_KEYS = {'/JS', '/JavaScript', '/RichMedia', '/XFA'}
FILE_KEYS = {'/EmbeddedFile', '/EmbeddedFiles', '/EF'}
ATTACH = 'attached'


def local_link(uri):
    """A link to a file on someone's computer or network share (file:, smb:, \\\\server). Readers may open it, or
    send the reader's Windows login to that server. In old newsletters these are slips, like file:///C:/Users/..."""
    return bool(re.match(r'(?i)\s*(file|smb):|\s*\\\\', str(uri)))


def is_c2pa(d):
    """Content Credentials (C2PA): a signed record of how the file was made, added by Adobe and Canva exports. Data, not code."""
    return str(d.get('/AFRelationship', '')) == '/C2PA_Manifest' or 'c2pa' in str(d.get('/Subtype', '')).lower()


def every_dict(pdf):
    """Every dictionary in the file: each numbered object, and the dictionaries written inside them
    (a link's action usually sits inside the link, not as an object of its own)."""
    import pikepdf
    for obj in pdf.objects:
        todo = [obj.stream_dict if isinstance(obj, pikepdf.Stream) else obj]
        seen = 0
        while todo:
            o = todo.pop()
            seen += 1
            if seen > 100_000:
                break
            if isinstance(o, pikepdf.Dictionary):
                yield o
                kids = o.values()
            elif isinstance(o, pikepdf.Array):
                kids = o
            else:
                continue
            for k in kids:
                if isinstance(k, (pikepdf.Dictionary, pikepdf.Array)) and not k.is_indirect:
                    todo.append(k)


def check_pdf(path):
    """Opens the PDF properly, compressed object streams included, and looks at every object in it.
    A plain text search misses names packed inside object streams, which most PDFs made since 2010 use.
    Gives '' (fine), ATTACH (only attached files, which strip_pdf removes) or the reason it is refused."""
    import pikepdf
    try:
        pdf = pikepdf.open(path)
    except pikepdf.PasswordError:
        return 'This PDF needs a password to open, so it cannot be checked. Upload a copy without a password.'
    except Exception:
        return 'This PDF is damaged and could not be read. Print it to a new PDF and upload that one.'
    attached = False
    with pdf:
        if len(pdf.pages) == 0:
            return 'This PDF has no pages.'
        if len(pdf.objects) > 2_000_000:
            return 'This PDF is far too complex, so it was refused.'
        for d in every_dict(pdf):
            keys = set(d.keys())
            if keys & BAD_KEYS:
                if '/XFA' in keys:
                    return 'This PDF is an XFA form, which can run code, so it was refused. Print it to a new PDF and upload that one.'
                return 'This PDF has scripts inside it, so it was refused. Print it to a new PDF and upload that one.'
            act = str(d.get('/S', ''))
            if act in BAD_ACTIONS:
                return 'This PDF has an action that runs something, opens another file or sends data, so it was refused. Print it to a new PDF and upload that one.'
            if act == '/URI':
                uri = str(d.get('/URI', '')).strip().lower()
                if re.match(r'(javascript|vbscript|data|ms-[a-z-]+):', uri):
                    return 'This PDF has a link that would run something on the reader\'s computer, so it was refused.'
                if local_link(uri):
                    attached = True   # usually a slip by the author; strip_pdf empties the link
            sub = str(d.get('/Subtype', ''))
            if sub in ('/Screen', '/RichMedia', '/Movie', '/Sound', '/3D'):
                return 'This PDF has media or 3D content inside it, so it was refused. Print it to a new PDF and upload that one.'
            if not is_c2pa(d) and (keys & FILE_KEYS or str(d.get('/Type', '')) == '/EmbeddedFile' or sub == '/FileAttachment'):
                attached = True
    return ATTACH if attached else ''


def strip_pdf(src, dst):
    """Takes attached files out: the attachments list, paperclip notes on pages, and files linked to the
    document or its pages (/AF). C2PA records stay. The pages themselves are not touched."""
    import pikepdf
    with pikepdf.open(src) as pdf:
        names = pdf.Root.get('/Names')
        if names is not None and '/EmbeddedFiles' in names:
            del names['/EmbeddedFiles']
        def keep_af(holder):
            if '/AF' in holder:
                kept = [f for f in holder.AF if is_c2pa(f)]
                if kept:
                    holder.AF = pikepdf.Array(kept)
                else:
                    del holder['/AF']
        keep_af(pdf.Root)
        for page in pdf.pages:
            keep_af(page.obj)
            if '/Annots' in page.obj:
                page.obj.Annots = pikepdf.Array([a for a in page.obj.Annots if str(a.get('/Subtype', '')) != '/FileAttachment'])
        # Links to files on someone's computer go nowhere for readers anyway: empty them
        for d in every_dict(pdf):
            if str(d.get('/S', '')) == '/URI' and local_link(d.get('/URI', '')):
                d.URI = pikepdf.String('')
        pages = len(pdf.pages)
        pdf.save(dst)
    with pikepdf.open(dst) as check:
        if len(check.pages) != pages:
            raise SystemExit('the pages changed')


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
    if len(a) == 2 and a[0] in ('check-pptx', 'check-pdf'):
        why = (check_pptx if a[0] == 'check-pptx' else check_pdf)(a[1])
        if why == ATTACH:
            print('This PDF has files attached inside it, or links to files on someone\'s computer. They are taken out; the pages stay as they are.')
            sys.exit(4)
        if why:
            print(why)
            sys.exit(3)
        return
    if len(a) == 3 and a[0] == 'strip-pdf':
        strip_pdf(a[1], a[2])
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
