"""Adds the admin demo to a built test site: python3 admin/demo/build.py OUT_FOLDER. Used only by the GitHub Pages workflow."""
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(sys.argv[1])
ADMIN = ROOT / 'admin'
for src, name in [('public/app.js', 'admin-app.js'), ('src/schema.js', 'admin-schema.js'), ('demo/demo.js', 'admin-demo.js'), ('demo/demo.css', 'admin-demo.css'), ('public/admin.css', 'admin.css')]:
    shutil.copy(ADMIN / src, OUT / name)
shutil.copy(ROOT / 'data' / 'content.json', OUT / 'admin-demo.json')


def swap(text, old, new):
    assert text.count(old) == 1, f'admin/public/index.html changed: {old}'
    return text.replace(old, new)


page = (ADMIN / 'public' / 'index.html').read_text(encoding='utf-8')
page = swap(page, 'src="app.js"', 'src="admin-demo.js"')
page = swap(page, '<link rel="stylesheet" href="admin.css">', '<link rel="stylesheet" href="admin.css">\n<link rel="stylesheet" href="admin-demo.css">')
page = swap(page, '<title>Website admin', '<title>Demo, website admin')
page = swap(page, '<div id="app">', '<div id="demo-bar">Demo with sample data. Try anything: nothing is saved, the website does not change, and a reload starts it again.</div>\n<div id="app">')
(OUT / 'admin-demo.html').write_text(page, encoding='utf-8')
print('admin demo added')
