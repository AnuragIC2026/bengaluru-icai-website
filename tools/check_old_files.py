#!/usr/bin/env python3
"""Look inside old PDFs and PowerPoints for the things malware uses.

PDF: JavaScript, launch actions, auto-run actions, embedded files, forms that send data,
Flash or 3D media, data hidden after the end of the file, and web code (PHP, script tags).
PowerPoint: macros, embedded programs or OLE objects, ActiveX, links to outside files,
and file types that should not be there.
Also checks that each file really is what its name says.

Usage: python3 tools/check_old_files.py <root folder> <list of paths, one per line> <report.json>
"""
import json, re, sys, zipfile, os
import pikepdf

root, listfile, out = sys.argv[1], sys.argv[2], sys.argv[3]
paths = [l.strip() for l in open(listfile, encoding='utf8') if l.startswith('/')]

PDF_BAD = {'/JS': 'JavaScript', '/JavaScript': 'JavaScript', '/Launch': 'launch action (runs a program)',
           '/EmbeddedFile': 'embedded file', '/EmbeddedFiles': 'embedded file', '/RichMedia': 'Flash or media',
           '/XFA': 'XFA form', '/SubmitForm': 'form that sends data', '/ImportData': 'imports data',
           '/GoToR': 'opens another file', '/GoToE': 'opens an embedded file', '/3D': '3D content'}
WEB = re.compile(rb'<\?php|eval\s*\(|base64_decode\s*\(|<script[\s>]|gzinflate\s*\(|shell_exec|passthru\s*\(|system\s*\(\$', re.I)


def walk(obj, seen, hits, uris, depth=0):
    if depth > 60:
        return
    try:
        if isinstance(obj, pikepdf.Dictionary) or isinstance(obj, pikepdf.Stream):
            og = getattr(obj, 'objgen', (0, 0))
            if og != (0, 0):
                if og in seen or depth > 0:
                    return          # indirect objects are each visited once from pdf.objects
                seen.add(og)
            for k in obj.keys():
                if k in PDF_BAD:
                    hits.add(PDF_BAD[k])
                if k == '/S':
                    s = str(obj.get('/S'))
                    if s in PDF_BAD:
                        hits.add(PDF_BAD[s])
                if k == '/URI':
                    try:
                        uris.add(str(obj.get('/URI'))[:200])
                    except Exception:
                        pass
                if k == '/AA':
                    hits.add('auto-run action (/AA)')
                if k in ('/Parent', '/P'):
                    continue
                walk(obj.get(k), seen, hits, uris, depth + 1)
        elif isinstance(obj, pikepdf.Array):
            for v in obj:
                walk(v, seen, hits, uris, depth + 1)
    except Exception as ex:
        hits.add(f'could not read part of it ({type(ex).__name__})')


def check_pdf(p, data):
    r = {'problems': [], 'notes': []}
    if not data.lstrip()[:5].startswith(b'%PDF'):
        r['problems'].append('not really a PDF (wrong start bytes)')
        return r
    tail = data[data.rfind(b'%%EOF') + 5:] if b'%%EOF' in data else b''
    if len(tail.strip()) > 64:
        r['notes'].append(f'{len(tail)} bytes after the end of the PDF')
        if WEB.search(tail):
            r['problems'].append('web code hidden after the end of the PDF')
    if WEB.search(data[:4096]):
        r['problems'].append('web code at the start of the file')
    hits, uris = set(), set()
    try:
        with pikepdf.open(p) as pdf:
            seen = set()
            walk(pdf.trailer, seen, hits, uris)
            for o in pdf.objects:
                walk(o, seen, hits, uris)
            oa = pdf.Root.get('/OpenAction')
            if oa is not None and isinstance(oa, pikepdf.Dictionary):
                s = str(oa.get('/S', ''))
                if s in ('/JavaScript', '/Launch', '/SubmitForm', '/ImportData', '/GoToR', '/URI'):
                    hits.add(f'runs {s[1:]} when opened')
            if '/AcroForm' in pdf.Root:
                r['notes'].append('has a fillable form')
    except pikepdf.PasswordError:
        r['notes'].append('password protected, could not look inside')
    except Exception as ex:
        r['notes'].append(f'damaged or unusual PDF: {type(ex).__name__}')
    for h in sorted(hits):
        (r['notes'] if h.startswith('could not read') else r['problems']).append(h)
    if uris:
        r['links'] = sorted(uris)
    return r


def check_pptx(p, data):
    r = {'problems': [], 'notes': []}
    if not data.startswith(b'PK'):
        if data.startswith(b'\xd0\xcf\x11\xe0'):
            r['problems'].append('old binary PowerPoint (.ppt) named .pptx')
        else:
            r['problems'].append('not really a PowerPoint file')
        return r
    try:
        z = zipfile.ZipFile(p)
    except Exception as ex:
        r['problems'].append(f'damaged zip: {type(ex).__name__}')
        return r
    names = z.namelist()
    for n in names:
        low = n.lower()
        if 'vbaproject' in low or low.endswith('.bin') and 'vba' in low:
            r['problems'].append(f'macro code: {n}')
        elif '/embeddings/' in low:
            kind = os.path.splitext(low)[1]
            (r['problems'] if kind in ('.bin', '.exe', '.dll', '.js', '.vbs', '.bat', '.cmd', '.ps1', '.scr', '.hta', '.lnk') else r['notes']).append(f'embedded object: {n}')
        elif '/activex/' in low:
            r['problems'].append(f'ActiveX control: {n}')
        elif re.search(r'\.(exe|dll|js|vbs|bat|cmd|ps1|scr|hta|lnk|php|jar)$', low):
            r['problems'].append(f'program file inside: {n}')
    try:
        ct = z.read('[Content_Types].xml').decode('utf8', 'replace')
        if 'macroEnabled' in ct:
            r['problems'].append('marked as macro enabled')
    except KeyError:
        r['problems'].append('missing [Content_Types].xml')
    ext_targets = set()
    for n in names:
        if n.endswith('.rels'):
            x = z.read(n).decode('utf8', 'replace')
            for m in re.finditer(r'<Relationship [^>]*>', x):
                tag = m[0]
                if 'TargetMode="External"' in tag:
                    t = re.search(r'Target="([^"]*)"', tag)
                    typ = re.search(r'Type="[^"]*/([^"/]+)"', tag)
                    t = t[1] if t else ''
                    ty = typ[1] if typ else ''
                    if ty == 'hyperlink' and re.match(r'(https?|mailto):', t, re.I):
                        ext_targets.add(t[:200])
                    else:
                        r['problems'].append(f'links to an outside {ty or "file"}: {t[:150]}')
    if ext_targets:
        r['links'] = sorted(ext_targets)
    return r


report, done = {}, 0
for rel in paths:
    p = root + rel
    if not os.path.exists(p):
        report[rel] = {'missing': True}
        continue
    data = open(p, 'rb').read()
    ext = rel.lower().rsplit('.', 1)[-1]
    res = check_pdf(p, data) if ext == 'pdf' else check_pptx(p, data) if ext == 'pptx' else {'problems': ['unexpected file type'], 'notes': []}
    res['bytes'] = len(data)
    report[rel] = res
    done += 1
json.dump(report, open(out, 'w'), indent=1, ensure_ascii=False)
bad = {k: v for k, v in report.items() if v.get('problems')}
print(f'checked {done}, missing {sum(1 for v in report.values() if v.get("missing"))}, with problems {len(bad)}')
for k, v in list(bad.items())[:40]:
    print(' ', k, '->', '; '.join(v['problems'])[:300])
