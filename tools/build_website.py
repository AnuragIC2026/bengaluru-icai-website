"""Builds the ICAI Bengaluru Branch (SIRC) main website into site/.

Plain HTML pages that share site.css and site.js. Upcoming events load live from the event portal's API,
with data/events.json as a fallback when the portal cannot be reached.
Run:  python3 tools/build_website.py
Settings (environment variables, defaults are for the live server):
  PORTAL_URL     address of the event registration portal
  PORTAL_API     where the portal's API answers (empty: no live events, the fallback file only)
  PORTAL_ROUTER  browser (clean addresses, VPS) or hash (GitHub Pages test portal)
  SITE_CONTENT   content file to build from (default data/content.json). The admin passes its own copy
  SITE_EVENTS    copy of the portal's event list (default data/events.json). The admin keeps a fresh one
  SITE_LASTMOD   file that remembers when each page last changed, for the sitemap (optional)
  SITE_OUT       folder to build into (default site/). The admin builds each published version in a new folder
All content is taken from bangaloreicai.org, bengaluru.icai.org and the branch's own material. Nothing is made up.
"""
import datetime
import hashlib
import html
import json
import os
import re
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(os.environ.get('SITE_OUT') or ROOT / 'site')
BRANCH = 'ICAI Bengaluru Branch (SIRC)'
INST = 'The Institute of Chartered Accountants of India'
# The registration portal lives at event.bangaloreicai.org. Set PORTAL_URL when building to point elsewhere.
PORTAL = os.environ.get('PORTAL_URL', 'https://event.bangaloreicai.org/').rstrip('/') + '/'
PORTAL_API = os.environ.get('PORTAL_API', PORTAL).rstrip('/')
PORTAL_ROUTER = os.environ.get('PORTAL_ROUTER', 'browser')
# Live address, used for canonical links and the sitemap. INDEX=no keeps test copies out of Google.
SITE_URL = os.environ.get('SITE_URL', 'https://bangaloreicai.org').rstrip('/')
INDEX = os.environ.get('INDEX', 'yes').lower() not in ('no', '0', 'false')
# The newsletter signup isn't connected to a mailing list yet (phase 2), so the live site leaves the form out.
# NEWSLETTER_FORM=demo shows it, for the test copy.
NEWSLETTER_FORM = os.environ.get('NEWSLETTER_FORM', '').lower() == 'demo'
# The contact page query form sends to the form service at /api/query. QUERY_FORM=demo, for the test copy, which has no server.
QUERY_FORM = os.environ.get('QUERY_FORM', 'live').lower()
# Pages and PDFs that still live on the old site. If the old site moves to a subdomain when bangaloreicai.org
# switches to the new server, set OLD_SITE (for example https://old.bangaloreicai.org) and every old link follows.
OLD = os.environ.get('OLD_SITE', 'https://bangaloreicai.org').rstrip('/')
e = html.escape

# ---------- editable content ----------
EN, EM = chr(0x2013), chr(0x2014)
MONTHS = 'January February March April May June July August September October November December'.split()


def no_dash(t):
    """No long dashes anywhere: number ranges become 'to', the rest a plain hyphen. In links they are percent encoded."""
    if re.match(r'(https?:|mailto:|tel:|media/|img/)', t):
        return t.replace(EN, '%E2%80%93').replace(EM, '%E2%80%94')
    t = re.sub(r'(\d)[ \t]*[' + EN + EM + r'][ \t]*(\d)', r'\1 to \2', t)
    return re.sub(r'[ \t]*[' + EN + EM + r'][ \t]*', ' - ', t)


def tidy(v):
    """Cleans every piece of text and leaves out items that are hidden or past their last day."""
    if isinstance(v, str):
        return no_dash(v)
    if isinstance(v, list):
        return [tidy(x) for x in v if not (isinstance(x, dict) and (x.get('hidden') or (x.get('until') and x['until'] < TODAY)))]
    if isinstance(v, dict):
        return {k: tidy(x) for k, x in v.items()}
    return v


# The branch works on Indian time, whatever the server clock says.
TODAY = os.environ.get('SITE_TODAY') or (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=5, minutes=30)).date().isoformat()
D = tidy(json.loads(Path(os.environ.get('SITE_CONTENT') or ROOT / 'data' / 'content.json').read_text(encoding='utf-8')))


# Search details of uploaded files, from the admin: { 'media/name.pdf': { title, summary, keywords, alt } }. All optional.
FILES = D.get('files') or {}


def file_info(link):
    return FILES.get(str(link or '').strip()) or {}


def file_alt(im):
    return file_info((im or {}).get('src')).get('alt', '')


# Documents shown on a page that have search details, for its structured data (seo.py). Filled while a page is drawn.
DOCS_LD = []


def doc_ld(title, link):
    """Remembers a document for the page's structured data. Only what the page shows: its title and summary."""
    info = file_info(link)
    if not info.get('summary'):
        return
    u = str(link).strip()
    kind = 'application/pdf' if u.lower().endswith('.pdf') else 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    DOCS_LD.append({'@type': 'DigitalDocument', 'name': title, 'description': info['summary'], 'url': u if re.match(r'https?://', u) else f'{SITE_URL}/{u}', 'encodingFormat': kind, 'inLanguage': 'en-IN'})


def doc_summary(link, cls='doc-sum'):
    s = file_info(link).get('summary', '')
    return f'<span class="{cls}">{e(s)}</span>' if s else ''


def search_text(*parts):
    """What the search box on a page matches: the words shown plus the file's keywords."""
    return e(' '.join(str(p) for p in parts if p).lower())


def url(h):
    """Only normal links get through. Anything else, such as javascript:, becomes a dead link."""
    h = str(h or '').strip()
    return h if re.match(r'(https?://|mailto:|tel:|#|[a-z0-9-]+\.html(#[\w-]*)?$|(media|img)/[\w./-]+$)', h) else '#'


# A PDF on this website (old newsletters at their old addresses, or one uploaded in the admin) can open in the book view.
OWN_PDF = re.compile(r'^(?:https?://(?:www\.)?bangaloreicai\.org/)?((?:assets/uploads|images/icons|downloads|media)/[\w./%-]+\.pdf)$', re.I)


def reader_link(link, title):
    """Address of the book view for this PDF, or '' when it is not one of ours."""
    m = OWN_PDF.match(str(link or '').strip())
    if not m or '..' in m[1]:
        return ''
    return 'newsletter-reader?' + urllib.parse.urlencode({'f': m[1], 't': title}, quote_via=urllib.parse.quote)


def nice_date(iso, short=False):
    y, m, d = (int(x) for x in iso.split('-'))
    return f'{d} {MONTHS[m - 1][:3] if short else MONTHS[m - 1]} {y}'


# ---------- icons (Lucide shapes, inlined) ----------
P = {
    'phone': '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
    'download': '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>',
    'chevrons-left': '<path d="m11 17-5-5 5-5"/><path d="m18 17-5-5 5-5"/>',
    'chevrons-right': '<path d="m6 17 5-5-5-5"/><path d="m13 17 5-5-5-5"/>',
    'expand': '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
    'wa': '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/><path d="M9.6 8.4c0 3.4 2.6 6 6 6l1.1-1.1a.7.7 0 0 0 0-1l-1.3-.9a.7.7 0 0 0-.9.1l-.5.5a5 5 0 0 1-2.5-2.5l.5-.5a.7.7 0 0 0 .1-.9l-.9-1.3a.7.7 0 0 0-1 0Z"/>',
    'mail': '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
    'tv': '<rect x="2" y="7" width="20" height="15" rx="2"/><path d="m17 2-5 5-5-5"/>',
    'briefcase': '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    'login': '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="m10 17 5-5-5-5"/><path d="M15 12H3"/>',
    'fb': '<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>',
    'yt': '<path d="M2.5 17a24 24 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.6 49.6 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24 24 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.6 49.6 0 0 1-16.2 0A2 2 0 0 1 2.5 17"/><path d="m10 15 5-3-5-3z"/>',
    'android': '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
    'cal': '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/>',
    'chev': '<path d="m6 9 6 6 6-6"/>',
    'home': '<path d="M3 21h18M5 21V9l7-5 7 5v12"/><path d="M9 21v-6h6v6"/>',
    'right': '<path d="m9 18 6-6-6-6"/>',
    'left': '<path d="m15 18-6-6 6-6"/>',
    'menu': '<path d="M4 6h16M4 12h16M4 18h16"/>',
    'mega': '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
    'award': '<circle cx="12" cy="8" r="6"/><path d="M15.5 12.9 17 22l-5-3-5 3 1.5-9.1"/>',
    'badge': '<path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76z"/><path d="m9 12 2 2 4-4"/>',
    'monitor': '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/><path d="m9 10 2 2 4-4"/>',
    'users': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    'userplus': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
    'cap': '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
    'laptop': '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20"/>',
    'cpu': '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/>',
    'compass': '<circle cx="12" cy="12" r="10"/><path d="m16.2 7.8-2.1 6.3-6.3 2.1 2.1-6.3z"/>',
    'mic': '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10a7 7 0 0 1-14 0M12 19v3"/>',
    'heart': '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/>',
    'scale': '<path d="m16 16 3-8 3 8c-.9.7-1.9 1-3 1s-2.1-.3-3-1zM2 16l3-8 3 8c-.9.7-1.9 1-3 1s-2.1-.3-3-1z"/><path d="M7 21h10M12 3v18M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
    'search': '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    'trend': '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
    'calc': '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M16 14v4M16 10h.01M12 10h.01M8 10h.01M12 14h.01M8 14h.01M12 18h.01M8 18h.01"/>',
    'file': '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v5h5M16 13H8M16 17H8M10 9H8"/>',
    'globe': '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    'headset': '<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>',
    'book': '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
    'layers': '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
    'help': '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
    'pin': '<path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    'map': '<path d="M14.1 4.6 9.9 2.4a2 2 0 0 0-1.8 0L3.6 4.7A1 1 0 0 0 3 5.6v14.8a1 1 0 0 0 1.5.9l3.6-1.8a2 2 0 0 1 1.8 0l4.2 2.1a2 2 0 0 0 1.8 0l4.5-2.2a1 1 0 0 0 .6-.9V3.6a1 1 0 0 0-1.5-.9l-3.6 1.8a2 2 0 0 1-1.8 0zM9 2.4v15.2M15 6.4v15.2"/>',
    'clock': '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    'pause': '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>',
}


def ic(name, cls=''):
    fill = 'currentColor' if name == 'pause' else 'none'
    return f'<svg class="{cls}" viewBox="0 0 24 24" fill="{fill}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{P[name]}</svg>'


# ---------- content ----------
# Main menu. Each entry: (label, key, [(text, href) or ('#', heading)], wide)
MENU = [
    ('About', 'about', [('About the branch', 'about.html'), ('Managing Committee', 'committee.html'), ('Roll of Honour', 'roll-of-honour.html'),
                        ("Chairperson's desk", 'chairperson.html'), ('Media corner', 'media.html'), ('Gallery', 'gallery.html')], False),
    ('Members', 'members', [('Members events', 'member-events.html'), ('UPDATES e-subscription', 'updates-subscription.html'), ('Register for an event', PORTAL), ('Know your CPE hours', 'https://cpe.icai.org/'),
                            ('Management Development (MDP)', 'mdp.html'), ('Finance for Non-Finance Executives', 'fnfe.html'), ('Member courses', 'member-courses.html'),
                            ('All forms', 'https://icai.org/new_post.html?post_id=1564&c_id=89'), ('E-payment terms', 'payment-terms.html')], False),
    ('Students', 'students', [('#', 'SICASA'), ('About SICASA', 'sicasa.html'), ("SICASA Chairman's message", 'sicasa-message.html'), ('SICASA newsletters', 'sicasa-newsletters.html'),
                              ('Students events', 'student-events.html'), ('E-book', 'http://ebook.bangaloreicai.org/'), ('CA course', 'https://www.icai.org/post.html?post_id=254&c_id=109'),
                              ('Student forms', 'https://icai.org/new_post.html?post_id=721&c_id=120'),
                              ('#', 'Courses'), ('IT Training (ITT)', 'itt.html'), ('Advanced ITT', 'advanced-itt.html'), ('Orientation Course', 'orientation.html'),
                              ('MCS course', 'mcs.html'), ('Online registration portal', 'https://www.icaionlineregistration.org/'), ('Registration letter', 'http://sircoficai.org/students/index.html'),
                              ('#', 'ITT and Advanced ITT'), ('ITT registration', 'itt-registration.html'), ('ITT results', 'itt-results.html'), ('ITT certificate', 'itt-certificate.html'),
                              ('ITT module test and exam', 'itt-module-test.html'), ('Advanced ITT registration', 'ait-registration.html'), ('Advanced ITT re-test', 'ait-retest.html'),
                              ('Advanced ITT certificate', 'ait-certificate.html')], True),
    ('Resources', 'resources', [('Branch newsletters', 'newsletters.html'), ('ICAI Tube', 'icai-tube.html'), ('Live TV', 'live-tv.html'),
                                ('Background materials', 'background-materials.html'), ('Annual reports', 'annual-reports.html'), ('Activity reports', 'activity-reports.html'),
                                ('Job portal', 'http://jobportal.bangaloreicai.org/'), ('Find a CA', 'http://canetworking.bangaloreicai.org/')], False),
    ('Contact', 'contact', [('Contact us', 'contact.html'), ('Branch contacts', 'branch-contacts.html')], False),
]

COURSES = [
    ('IT Training (ITT)', f'₹{e(D["fees"]["itt"])}', 'The 100-hour ICITSS IT course with module tests', 'itt.html'),
    ('Advanced ITT', f'₹{e(D["fees"]["ait"])}', 'ERP audit, IT controls, Excel for audit, databases', 'advanced-itt.html'),
    ('Orientation Course', f'₹{e(D["fees"]["orientation"])}', 'Soft skills and orientation before articleship', 'orientation.html'),
    ('MCS course', f'₹{e(D["fees"]["gmcs"])}', 'Management and Communication Skills, part of Advanced ICITSS', 'mcs.html'),
]

HELP = {
    'member': ("I'm a member", [
        ('cal', 'Register for an event', 'Seminars, workshops and study circles', PORTAL),
        ('award', 'Know your CPE hours', 'Check your credits on the ICAI portal', 'https://cpe.icai.org/'),
        ('badge', 'Generate a UDIN', 'Create and verify document numbers', 'https://udin.icai.org/'),
        ('monitor', 'Self Service Portal', 'ICAI services for members and firms', 'https://eservices.icai.org/'),
        ('users', 'Join a study circle', 'Regular CPE meetings on current topics', 'member-events.html'),
        ('userplus', 'Become a branch member', 'For CAs from other branches working here', f'{OLD}/ca/become_blore_branch_member'),
    ]),
    'student': ("I'm a student", [
        ('cap', 'SICASA events', 'Seminars and programmes for students', 'student-events.html'),
        ('laptop', 'IT Training (ITT)', f'15 days, ₹{D["fees"]["itt"]}', 'itt.html'),
        ('cpu', 'Advanced ITT', f'15 days, ₹{D["fees"]["ait"]}', 'advanced-itt.html'),
        ('compass', 'Orientation Course', f'15 days, ₹{D["fees"]["orientation"]}', 'orientation.html'),
        ('mic', 'MCS course', f'15 days, ₹{D["fees"]["gmcs"]}', 'mcs.html'),
        ('heart', 'Find a mentor', 'Guidance from experienced CAs', 'http://mentors.bangaloreicai.org/'),
    ]),
    'other': ('Everyone else', [
        ('compass', 'Career counselling', 'Learn about becoming a CA', f'{OLD}/career/counselling'),
        ('scale', 'Tax Clinic', 'Free answers on income tax, GST and customs', f'{OLD}/ca/taxclinic'),
        ('search', 'Find a CA', 'Search members by area and specialisation', 'http://canetworking.bangaloreicai.org/'),
        ('trend', 'Management Development', 'Programmes for corporates and executives', 'mdp.html'),
        ('calc', 'Finance for Non-Finance Executives', 'Weekend course for professionals', 'fnfe.html'),
        ('briefcase', 'Job portal', 'Articleship, assistant and qualified CA roles', 'http://jobportal.bangaloreicai.org/'),
    ]),
}

QUICK = [('globe', 'ICAI', 'https://www.icai.org/'), ('headset', 'ICAI Call Sahayata', 'https://icai-call-sahayata.icai.org/'),
         ('monitor', 'Self Service Portal', 'https://eservices.icai.org/'), ('book', 'Digital Learning Hub', 'https://learning.icai.org/iDH/icai/'),
         ('layers', 'eServices', 'https://www.icai.org/eservices.shtml'), ('badge', 'UDIN', 'https://udin.icai.org/'),
         ('file', 'CDS', 'https://cds.icai.org/#/'), ('help', 'eSahaayataa', 'https://help.icai.org/'), ('tv', 'ICAI TV', 'https://icaitv.com/')]

CENTRES = [
    ('Vasanth Nagar (ICAI Bhawan)', 'ICAI Bhawan, 16/O Millers Tank Bed Area, Vasanth Nagar, Bengaluru 560052', '',
     'https://www.google.com/maps/search/?api=1&query=ICAI%20Bhawan%2C%2016%2FO%20Millers%20Tank%20Bed%20Area%2C%20Vasanth%20Nagar%2C%20Bengaluru%20560052'),
    ('Basavanagudi (South Centre)', 'Sanjay Towers, 216 Subbarama Chetty Road, Basavanagudi, Bengaluru 560004', '',
     'https://www.google.com/maps/search/?api=1&query=Sanjay%20Towers%2C%20216%20Subbarama%20Chetty%20Road%2C%20Basavanagudi%2C%20Bengaluru%20560004'),
    ('Race Course Road Centre', '29/1 Race Course Road, Gandhi Nagar, Bengaluru 560002', '',
     'https://www.google.com/maps/search/?api=1&query=29/1%20Race%20Course%20Road%2C%20Gandhi%20Nagar%2C%20Bengaluru%20560002'),
]

def avatar(m):
    if m.get('photo'):
        return f'<div class="p-av has-photo" aria-hidden="true">{small_photo(m["photo"])}</div>'
    return f'<div class="p-av" aria-hidden="true">{e(initials(m["name"]))}</div>'


def small_photo(im):
    return f'<img src="{e(im["src"])}" alt="" width="{int(im["w"])}" height="{int(im["h"])}" loading="lazy">'


def initials(name):
    parts = [p for p in name.replace('.', ' ').split() if p[0].isalpha()]
    if not parts:
        return 'CA'
    return (parts[0][0] + parts[-1][0]).upper() if len(parts) > 1 else parts[0][:2].upper()


def whatsapp_link():
    """The Branch WhatsApp channel, next to Facebook and YouTube. Shown once the link is filled in the admin (Home page text)."""
    w = str(D['home'].get('whatsapp') or '').strip()
    return f'<a href="{e(w)}" aria-label="WhatsApp channel">{ic("wa")}</a>' if re.match(r'^https://(whatsapp\.com/channel/|www\.whatsapp\.com/channel/|chat\.whatsapp\.com/|wa\.me/)[\w/-]+$', w) else ''


def stats_html():
    """The Branch in numbers, from the admin (Home page text, Numbers). A value like 23,000+ counts up to 23000 and keeps its +."""
    out = []
    for x in D['home'].get('stats') or []:
        v = str(x.get('value', '')).strip()
        m = re.match(r'^([^\d]*)([\d,]+)(.*)$', v)
        if not m:
            out.append(f'<div class="stat"><b>{e(v)}</b><span>{e(x.get("label", ""))}</span></div>')
            continue
        n = digits(m[2])
        year = len(n) == 4 and ',' not in m[2] and not m[1] and not m[3]
        attrs = f'data-to="{n}"' + (' data-plain' if year else '') + (f' data-suffix="{e(m[3])}"' if m[3] else '') + (f' data-prefix="{e(m[1])}"' if m[1] else '')
        out.append(f'<div class="stat"><b {attrs}>{e(v)}</b><span>{e(x.get("label", ""))}</span></div>')
    return '\n    '.join(out)


def digits(t):
    return re.sub(r'\D', '', str(t)) or '0'


# Search titles, structured data and event rows
exec(Path(__file__).with_name('seo.py').read_text(encoding='utf-8'))
exec(Path(__file__).with_name('events_html.py').read_text(encoding='utf-8'))


def asset(f):
    """Adds a version to a file's address, so browsers can keep it for a year and still get changes at once."""
    src = OUT / f if f in ('config.js', 'events.js', 'js-on.js') else ROOT / 'site' / f
    return f'{f}?v={hashlib.sha256(src.read_bytes()).hexdigest()[:10]}'


# ---------- shared page parts ----------
CRUMBS = []
PAGES = {}


def head(name):
    title, desc = SEO[name]
    url = page_url(name)
    index = INDEX and name not in NOINDEX
    return f'''<!DOCTYPE html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<meta name="robots" content="{'index, follow, max-image-preview:large' if index else 'noindex, follow' if INDEX else 'noindex, nofollow'}">
<link rel="canonical" href="{e(url)}">
<meta name="theme-color" content="#2C3A92">
<meta property="og:type" content="website">
<meta property="og:url" content="{e(url)}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:site_name" content="{BRANCH}">
<meta property="og:locale" content="en_IN">
<meta property="og:image" content="{e(SITE_URL)}/img/share.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{BRANCH}, {INST}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="favicon.ico" sizes="48x48">
<link rel="icon" href="img/icon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="img/icon-180.png">
<link rel="preload" href="fonts/manrope-latin-800-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{asset("site.css")}">
<script src="{asset("js-on.js")}"></script>
{json_ld(name, CRUMBS)}</head>
<body>
<a class="skip" href="#main">Skip to content</a>'''


# Icon and one line under each main menu item. Shown only in the phone and tablet menu.
MENU_META = {'About': ('home', 'Branch, committee, gallery'), 'Members': ('users', 'Events, CPE, MDP, forms'),
             'Students': ('cap', 'SICASA, ITT, courses'), 'Resources': ('book', 'Newsletters, videos, reports'),
             'Contact': ('phone', 'Address, phone, people')}


def count_badge(cls, kind):
    """Number of open events. Left out when it is 0, because a 0 makes the branch look idle. site.js updates it."""
    xs = [x for x in EVENTS if x.get('status') != 'closed' and (kind == 'open' or x['_student'] == (kind == 'students'))]
    n = len(xs)
    return f'<span class="{cls}" data-count="{kind}"{"" if n else " hidden"}>{n or ""}</span>'


def newsletter_signup():
    if not NEWSLETTER_FORM:
        return '<div><h2>Branch newsletter</h2><p>Monthly news and upcoming programmes from the branch.</p><p><a class="more" href="newsletters.html">Read the newsletters ' + ic("right") + '</a></p></div>'
    return '''<div><h2>Branch newsletter</h2><p>Monthly news and upcoming programmes, by email.</p>
        <label class="nl-label" for="nl-email">Email address</label>
        <form class="nl-form" novalidate><input id="nl-email" name="email" type="email" placeholder="you@example.com" autocomplete="email"><button class="btn btn-primary" type="submit">Sign up</button></form>
        <p class="nl-msg" role="status"></p>
      </div>'''


def topbar(active):
    items = []
    for label, key, links, wide in MENU:
        drop = ''.join(f'<li class="drop-h">{e(h)}</li>' if t == '#' else f'<li><a href="{e(h)}">{e(t)}</a></li>' for t, h in links)
        cur = ' aria-current="page"' if key == active else ''
        icon, line = MENU_META.get(label, ('', ''))
        mi = f'<span class="mi mi-{label.lower()}" aria-hidden="true">{ic(icon)}</span>' if icon else ''
        sub = f'<small>{e(line)}</small>' if line else ''
        items.append(f'<li class="has-drop{" wide-li" if wide else ""}"><button class="nav-top" type="button" aria-expanded="false"{cur}>{mi}<span class="mt">{label} {sub}</span>{ic("chev")}</button><ul class="drop{" wide" if wide else ""}">{drop}</ul></li>')
    return f'''
<div class="util" role="region" aria-label="Contacts and quick links"><div class="wrap">
  <div class="util-l"><a href="tel:+918043944868">{ic("phone")}080 4394 4868</a><a href="mailto:bangalore@icai.org">{ic("mail")}bangalore@icai.org</a></div>
  <div class="util-r">
    <a href="index.html#events">Upcoming events {count_badge("badge", "open")}</a>
    <a href="live-tv.html">{ic("tv")}Live TV</a>
    <a href="http://jobportal.bangaloreicai.org/">{ic("briefcase")}Job portal</a>
    <a class="ssp" href="https://eservices.icai.org/">{ic("login")}SSP Login</a>
    <span class="soc"><a href="https://www.facebook.com/bangaloreicai/" aria-label="Facebook">{ic("fb")}</a><a href="https://www.youtube.com/channel/UC3P24xZySPcyEz3YJmw3qQQ" aria-label="YouTube">{ic("yt")}</a>{whatsapp_link()}</span>
  </div>
</div></div>
<header class="head">
  <div class="wrap">
    <a class="brand" href="index.html" aria-label="{BRANCH}, {INST}, home">
      <img src="img/icai-emblem.png" alt="ICAI emblem" width="66" height="64">
      <span class="divider" aria-hidden="true"></span>
      <span class="brand-text"><b>{BRANCH}</b><span>{INST}</span></span>
    </a>
    <nav class="nav" aria-label="Main">
      <ul>{"".join(items)}</ul>
      <a class="btn btn-primary nav-cta" href="{PORTAL}">{ic("cal")}Register for events</a>
      <div class="nav-contact"><a href="tel:+918043944868">{ic("phone")}080 4394 4868</a><a href="mailto:bangalore@icai.org">{ic("mail")}bangalore@icai.org</a></div>
    </nav>
    <a class="btn btn-primary head-cta" href="{PORTAL}">{ic("cal")}Register</a>
    <button class="burger" type="button" aria-label="Menu" aria-expanded="false">{ic("menu")}</button>
  </div>
</header>'''


def footer():
    quick = [('About the branch', 'about.html'), ('Managing Committee', 'committee.html'), ('Event registration', PORTAL), ('Gallery', 'gallery.html'), ('Branch newsletters', 'newsletters.html'), ('Grievance cell', f'{OLD}/home/suggestion'), ('Contact us', 'contact.html')]
    more = [('Branch contacts', 'branch-contacts.html'), ('E-payment terms', 'payment-terms.html'), ('Privacy policy', 'privacy-policy.html'),
            ('Cancellation policy', 'cancellation-policy.html'), ('Refund policy', 'refund-policy.html'), ('SIRC of ICAI', 'http://sircoficai.org/')]
    li = lambda xs: ''.join(f'<li><a href="{e(h)}">{e(t)}</a></li>' for t, h in xs)
    return f'''
<footer class="foot">
  <div class="blobs" aria-hidden="true"><i></i><i></i><i></i></div>
  <div class="wrap">
    <div class="foot-grid">
      <div>
        <div class="foot-logos"><img src="img/icai-emblem.png" alt="ICAI emblem" width="58" height="56"><img src="img/ca-india.png" alt="CA India" width="75" height="56"></div>
        <p class="foot-name">{BRANCH} <span>{INST}</span></p>
        <address>ICAI Bhawan, 16/O Millers Tank Bed Area,<br>Vasanth Nagar, Bengaluru 560052<br>
        <a href="tel:+918043944868">080 4394 4868</a> / 876<br><a href="mailto:bangalore@icai.org">bangalore@icai.org</a></address>
        <div class="soc"><a href="https://www.facebook.com/bangaloreicai/" aria-label="Facebook">{ic("fb")}</a><a href="https://www.youtube.com/channel/UC3P24xZySPcyEz3YJmw3qQQ" aria-label="YouTube">{ic("yt")}</a>{whatsapp_link()}<a href="https://play.google.com/store/apps/details?id=com.bangaloreicai.app" aria-label="Android app">{ic("android")}</a></div>
      </div>
      <div><h2>Quick links</h2><ul>{li(quick)}</ul></div>
      <div><h2>More</h2><ul>{li(more)}</ul></div>
      {newsletter_signup()}
    </div>
    <div class="foot-bottom"><span>&copy; {TODAY[:4]} {BRANCH}</span><span>Under the Southern India Regional Council of {INST}</span></div>
  </div>
</footer>'''


def clean_links(t):
    """Links inside the site use the same short addresses Google is given: about, not about.html."""
    return re.sub(r'href="([a-z0-9-]+)\.html(#[^"]*)?"', lambda m: f'href="{"./" if m[1] == "index" else m[1]}{m[2] or ""}"', t)


# Screen readers, Google and copy and paste read the page as plain text. Two text tags side by side
# (a course name and its fee, a month and its year) then run together, like "October2026".
# A plain space between them fixes that. Inside the grid and flex layouts it doesn't show.
INLINE = 'a|b|i|em|strong|span|small|time|abbr|label|mark'
GLUE = re.compile(rf'(</(?:{INLINE})>)(?=(<(?:{INLINE})[\s>][^>]*))')


def space_between(html_text):
    # The "New" tag stays on the line of the word before it, as it did without the space
    return GLUE.sub(lambda m: m.group(1) + ('&nbsp;' if re.match(r'<span class="?new\b', m.group(2)) else ' '), html_text)


# ---------- capital letters (client feedback, 30 Dec 2026) ----------
# Headings, menus, the side menu, breadcrumbs, buttons and tabs take capital first letters, like
# "Register for an Event". Small joining words stay small. Words already in capitals (ICAI, CPE, 2026-27) stay.
# "Branch" always has a capital B, in every sentence too. Done on the finished page, so text typed in the admin follows it.
SMALL = {'a', 'an', 'the', 'and', 'or', 'nor', 'but', 'for', 'of', 'in', 'on', 'at', 'to', 'by', 'with', 'as', 'via', 'vs', 'per', 'from', 'into', 'over'}
TITLE_TAGS = {'h1', 'h2', 'h3', 'h4', 'button', 'nav', 'th'}
TITLE_CLASS = re.compile(r'\b(btn|kick|s-kick|drop-h|util|foot-col|tabs|seg|book-btns|rd-bar)\b')
NO_TITLE_CLASS = re.compile(r'\b(ev-list|ev-row|sr-only|q-text|person|doc-sum|book-sum)\b')
VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'}


def _cap_word(w, first, last):
    """One word, which may have punctuation round it and hyphens in it."""
    m = re.match(r'^([^\w&]*)([\w\'.&#;-]*?)([^\w;]*)$', w)
    if not m or not m[2] or m[2].startswith('&'):
        return w
    lead, core, tail = m.groups()
    if not first and not last and core.lower() in SMALL and not lead.strip('('):
        return lead + core.lower() + tail
    if any(c.isupper() for c in core) or any(c.isdigit() for c in core) or core.startswith(('http', 'www.')) or '@' in w:
        if core.startswith(('http', 'www.')) or re.match(r'^[a-z]+[A-Z]', core):
            return w
        # Each part of a hyphenated word: E-payment becomes E-Payment, 2026-27 and ICAI stay as they are
        return lead + '-'.join(x[:1].upper() + x[1:] if x.isalpha() and x.islower() else x for x in core.split('-')) + tail
    return lead + '-'.join(x[:1].upper() + x[1:] for x in core.split('-')) + tail


def title_case(t):
    words = t.split(' ')
    real = [i for i, w in enumerate(words) if re.search(r'\w', w)]
    out = []
    for i, w in enumerate(words):
        if i not in real:
            out.append(w); continue
        prev = words[i - 1] if i else ''
        first = i == real[0] or prev.endswith((':', '?', '!')) or prev in ('-', '|', '/')
        out.append(_cap_word(w, first, i == real[-1]))
    return ' '.join(out)


def capital_branch(t):
    return re.sub(r'\bbranch(es)?\b', lambda m: 'Branch' + (m[1] or ''), t)


def capitals(doc):
    """Walks the page's tags and text: title case where TITLE_TAGS/TITLE_CLASS say, capital B in Branch everywhere."""
    out, stack = [], []
    for tag, text in re.findall(r'(<!--.*?-->|<[^>]+>)|([^<]+)', doc, re.S):
        if text:
            if stack and stack[-1][0] in ('script', 'style'):
                out.append(text); continue
            t = capital_branch(text)
            if any(x[1] for x in stack) and not any(x[2] for x in stack) and t.strip():
                t = title_case(t)
            out.append(t); continue
        m = re.match(r'<(/?)([a-zA-Z][\w-]*)', tag)
        if not m or tag.startswith('<!'):
            out.append(tag); continue
        close, name = m[1], m[2].lower()
        if close:
            while stack and stack[-1][0] != name and stack[-1][0] not in ('nav', 'footer', 'main', 'body'):
                stack.pop()
            if stack and stack[-1][0] == name:
                stack.pop()
        elif name not in VOID and not tag.endswith('/>'):
            cls = (re.search(r'\sclass="([^"]*)"', tag) or [None, ''])[1]
            role = (re.search(r'\srole="([^"]*)"', tag) or [None, ''])[1]
            stack.append((name, name in TITLE_TAGS or bool(TITLE_CLASS.search(cls)) or role in ('tab', 'menuitem'), bool(NO_TITLE_CLASS.search(cls))))
        # Words people read in attributes: picture text, labels, tooltips, page descriptions
        tag = re.sub(r'(\s(?:alt|title|aria-label|placeholder|content)=")([^"]*)(")', lambda a: a[1] + capital_branch(a[2]) + a[3], tag)
        out.append(tag)
    return ''.join(out)


def page(name, title, desc, active, body, events=False, scripts=''):
    # No inline scripts that run, so the server can forbid them (blocks injected code). Titles come from seo.py.
    data = f'<script src="{asset("config.js")}" defer></script>\n<script src="{asset("events.js")}" defer></script>\n'
    main = f'\n<main id="main">\n{body}\n</main>'
    rest = space_between(topbar(active) + main + footer())
    rest = re.sub(r'http://(?:www\.)?bangaloreicai\.org(?=[/"#?])', 'https://bangaloreicai.org', rest)
    if OLD != 'https://bangaloreicai.org':
        rest = re.sub(r'https://(?:www\.)?bangaloreicai\.org(?=[/"#?])', OLD, rest)
    doc = capitals(clean_links(head(name) + rest)) + f'\n{data}<script src="{asset("site.js")}" defer></script>\n{scripts}</body>\n</html>\n'
    assert chr(0x2014) not in doc and chr(0x2013) not in doc, 'long dash found'
    (OUT / name).write_text(doc, encoding='utf-8')
    PAGES[name] = main
    CRUMBS.clear()
    DOCS_LD.clear()


# ---------- home ----------
BLOBS = '<div class="blobs" aria-hidden="true"><i></i><i></i><i></i></div><div class="grid-bg" aria-hidden="true"></div>'


def home_slides(H, team, chair):
    """Slides after the welcome one: the latest newsletter, the banners from the admin, and the office bearers."""
    out, tabs, news_card = [], ['Welcome'], ''
    news = D['newsletters']
    if news:
        def cover(n, k):
            # The real cover of the issue, picked up from the newsletter list, so a new issue shows here by itself
            if n.get('cover'):
                return f'<div class="cover cover-img cover-{k}">{figimg(n["cover"], "", lazy=False)}</div>'
            month, _, year = n['title'].rpartition(' ')
            return f'<div class="cover cover-{k} glass"><small>Branch newsletter</small><b>{e(month or year)}</b><i>{e(year if month else "")}</i><div class="bars"><span></span><span></span><span></span></div></div>'
        link = e(reader_link(news[0]['link'], f'{news[0]["title"]} Newsletter') or url(news[0]['link']))
        covers = (cover(news[1], 1) if len(news) > 1 else '') + '\n          ' + cover(news[0], 2)
        tabs.append('Newsletter')
        out.append(('s-news', f'''        <div>
          <span class="s-kick">Branch newsletter</span>
          <p class="s-title">The {e(news[0]["title"])} issue is out</p>
          <p class="s-text">Read the latest branch newsletter, or browse past issues.</p>
          <div class="s-btns"><a class="btn btn-grad" href="{link}">Read the newsletter</a><a class="btn btn-glass" href="newsletters.html">Past issues</a></div>
        </div>
        <div class="art" aria-hidden="true">
          {covers}
        </div>'''))
        news_card = f'<div class="newsl"><div><small>Branch newsletter</small><h3>The {e(news[0]["title"])} issue is out</h3><p>Read the latest branch newsletter.</p></div><a class="btn btn-primary" href="{link}">Read it</a></div>'
    first, first_tabs = [], []
    for b in D['banners']:
        btn = f'<div class="s-btns"><a class="btn btn-grad" href="{e(url(b["link"]))}">{e(b["button"] or "Know more")}</a></div>' if b.get('link') else ''
        im = b.get('image')
        art = f'<div class="art"><figure class="banner glass"><img src="{e(im["src"])}" alt="{e(b.get("alt") or file_alt(im) or b["title"])}" width="{int(im["w"])}" height="{int(im["h"])}" {'fetchpriority="high"' if b.get('first') and not first else 'loading="lazy"'}></figure></div>' if im else ''
        (first_tabs if b.get('first') else tabs).append(b['tab'])
        # Banners before the Welcome slide (the ICAI leadership) get the wide layout: the picture across the slide, the words below it
        (first if b.get('first') else out).append(('s-wofa s-wide' if b.get('first') and im else 's-wofa', f'''        <div>
          {f'<span class="s-kick">{e(b["kick"])}</span>' if b.get("kick") else ""}
          <p class="s-title">{e(b["title"])}</p>
          <p class="s-text">{e(b["text"])}</p>
          {btn}
        </div>
        {art}'''))
    if chair:
        rest = [m for m in team if m is not chair and m.get('photo')][:4]
        av = [f'<span class="av av-sm av-{k} has-photo">{small_photo(m["photo"])}</span>' for k, m in enumerate(rest, 1)]
        if chair.get('photo'):
            av.insert(2, f'<span class="av av-lg has-photo">{small_photo(chair["photo"])}</span>')
        video = f'<a class="btn btn-glass" href="{e(url(H["teamVideo"]))}">Watch the investiture</a>' if H.get('teamVideo') else ''
        tabs.append('Office bearers')
        out.append(('s-team', f'''        <div>
          <span class="s-kick">Managing Committee, {e(H["term"])}</span>
          <p class="s-title">Meet your office bearers</p>
          <p class="s-text">CA. {e(chair["name"])} is the {e(chair["role"])} of the branch for {e(H["term"])}.</p>
          <div class="s-btns"><a class="btn btn-grad" href="committee.html">Meet the committee</a>{video}</div>
        </div>
        <div class="art" aria-hidden="true"><div class="team">
          {"".join(av)}
        </div></div>'''))
    # Banners marked "first" go before the Welcome slide, the rest after it.
    tabs = first_tabs + tabs
    def draw(items, start):
        return ''.join(f'''    <div class="slide {cls}{" on" if k == 1 else ""}" aria-roledescription="slide" aria-label="{k} of {len(tabs)}, {e(tabs[k - 1])}">
      {BLOBS}
      <div class="wrap">
{inner}
      </div>
    </div>
''' for k, (cls, inner) in enumerate(items, start))
    n = len(first)
    return draw(first, 1), draw(out, n + 2), n, ''.join(f'<button type="button" aria-pressed="{str(k == 0).lower()}">{e(t)}</button>' for k, t in enumerate(tabs)), news_card


def chair_section(H, chair):
    if not chair or not H.get('chairQuote'):
        return ''
    photo = f'<div class="chair-av has-photo" aria-hidden="true">{small_photo(chair["photo"])}</div>' if chair.get('photo') else f'<div class="chair-av" aria-hidden="true">{e(initials(chair["name"]))}</div>'
    return f'''<section class="chair" aria-labelledby="chair-h">
  <div class="blobs" aria-hidden="true"><i></i><i></i><i></i></div>
  <div class="wrap">
    {photo}
    <div class="chair-card glass">
      <small id="chair-h">{e(chair["role"])}'s Desk</small>
      <blockquote>{e(H["chairQuote"])}</blockquote>
      <p class="who"><b>CA. {e(chair["name"])}</b>, {e(chair["role"])}, {e(H["term"])}</p>
      <div class="s-btns"><a class="btn btn-light" href="chairperson.html">Read the {e(chair["role"])}'s Communique</a><a class="btn btn-outline-light" href="committee.html">Meet the committee</a></div>
    </div>
  </div>
</section>

'''


def home():
    H = D['home']
    term = e(H['term'])
    ticker = ''.join(f'<a href="{e(url(n["link"]))}">{e(n["title"])}</a>' for n in D['notices'][:5])
    tasks = []
    tabs = []
    for i, (key, (label, items)) in enumerate(HELP.items()):
        tabs.append(f'<button role="tab" id="t-{key}" aria-controls="p-{key}" aria-selected="{str(i == 0).lower()}" tabindex="{0 if i == 0 else -1}">{e(label)}</button>')
        cards = ''.join(f'<a class="task{" student" if key == "student" else ""}" href="{e(h)}"><span class="ic">{ic(icon)}</span><span><b>{e(t)}</b><small>{e(s)}</small></span></a>' for icon, t, s, h in items)
        tasks.append(f'<div class="tasks" role="tabpanel" id="p-{key}" aria-labelledby="t-{key}"{"" if i == 0 else " hidden"}>{cards}</div>')
    notices = ''.join(f'<li><a href="{e(url(n["link"]))}"><span class="ic">{ic("mega")}</span><span><b>{e(n["title"])}</b>{"<span class=new>New</span>" if n.get("isNew") else ""}<small>{e(n["text"] or file_info(n["link"]).get("summary", ""))}</small></span>{ic("right", "chev")}</a></li>' for n in D['notices'])
    courses = ''.join(f'<li><a href="{e(h)}"><b>{e(t)}</b><span class="fee">{f}</span><small>{e(s)}</small><small class="dur">15 days</small></a></li>' for t, f, s, h in COURSES)
    quick = ''.join(f'<a href="{e(h)}"><span class="ic">{ic(icon)}</span>{e(t)}</a>' for icon, t, h in QUICK)
    team = [m for m in D['committee'] if m.get('onHome')]
    people = ''.join(f'<div class="person">{avatar(m)}<b>CA. {e(m["name"])}</b><span>{e(m["role"])}</span></div>' for m in team)
    chair = next((m for m in D['committee'] if m['group'] == 'bearer'), None)
    lead_slides, slides, n_lead, slide_tabs, news_card = home_slides(H, team, chair)
    welcome = ''.join(f'<p>{e(x.strip())}</p>' for x in H['welcome'].split('\n') if x.strip())
    centres = ''.join(f'<div class="centre"><span class="pin">{ic("pin")}</span><h3>{e(n)}</h3><p>{e(a)}</p><a class="more" href="{e(m)}">Get directions {ic("right")}</a></div>' for n, a, _, m in CENTRES)
    body = f'''
<div class="ticker"><div class="wrap">
  <span class="tk-label">{ic("mega")}Latest</span>
  <div class="tk-view"><div class="tk-track">{ticker}</div></div>
  <a class="tk-all" href="#notices">All notices</a>
</div></div>

<h1 class="sr-only">Bengaluru's home for Chartered Accountants: {BRANCH}</h1>
<section class="slider" aria-roledescription="carousel" aria-label="Highlights">
  <div class="slides">
{lead_slides}    <div class="slide s-welcome{"" if n_lead else " on"}" aria-roledescription="slide" aria-label="{n_lead + 1} of {slide_tabs.count("<button")}, Welcome">
      <div class="blobs" aria-hidden="true"><i></i><i></i><i></i></div><div class="grid-bg" aria-hidden="true"></div>
      <div class="wrap">
        <div>
          <span class="s-kick">Since 1962, the largest branch of ICAI</span>
          <p class="s-title">Bengaluru's home for Chartered Accountants</p>
          <p class="s-text">Seminars, study circles, CPE and student courses from ICAI Bengaluru Branch (SIRC).</p>
          <div class="s-btns"><a class="btn btn-grad" href="#events">See upcoming events</a><a class="btn btn-glass" href="https://cpe.icai.org/">Check your CPE hours</a></div>
        </div>
        <div class="art"><div class="orbit" aria-hidden="true"></div><div class="week glass"><h2>Coming up</h2><ul id="week-list">{event_week()}</ul></div></div>
      </div>
    </div>
{slides}  </div>
  <div class="s-bar"><div class="wrap"><div class="s-bar-in glass">
    <div class="s-tabs" role="group" aria-label="Choose a highlight">
      {slide_tabs}
    </div>
    <div class="s-ctrl">
      <button class="prev" type="button" aria-label="Previous slide">{ic("left")}</button>
      <button class="pause" type="button" aria-label="Pause slides"></button>
      <button class="next" type="button" aria-label="Next slide">{ic("right")}</button>
    </div>
  </div></div></div>
  <div class="s-progress" aria-hidden="true"><i></i></div>
</section>

<section class="help-sec" aria-labelledby="help-h">
  <div class="wrap help">
    <div>
      <span class="rule" aria-hidden="true"></span>
      <h2 id="help-h">How can we help you today?</h2>
      <div class="help-tabs" role="tablist" aria-label="Who are you" data-tabs>{"".join(tabs)}</div>
    </div>
    <div>{"".join(tasks)}</div>
  </div>
</section>

<section class="welcome" aria-labelledby="wl-h">
  <div class="wrap story">
    <div class="story-photos">
      <figure class="ph-a"><img src="img/branch-office-bearers.webp" alt="Office bearers of the branch outside the branch building" width="1000" height="890" loading="lazy"><figcaption>Office bearers outside the branch building</figcaption></figure>
      <figure class="ph-b"><img src="img/icai-bhawan.webp" alt="ICAI Bhawan, the branch building in Vasanth Nagar" width="760" height="741" loading="lazy"></figure>
    </div>
    <div class="prose">
      <span class="rule" aria-hidden="true"></span><h2 id="wl-h">Welcome to ICAI Bengaluru Branch (SIRC)</h2>
      {welcome}
      <div class="s-btns"><a class="btn btn-primary" href="about.html">Know more about the branch</a><a class="btn btn-ghost" href="roll-of-honour.html">Roll of Honour</a></div>
    </div>
  </div>
</section>

<section class="events-sec" id="events" aria-labelledby="ev-h">
  <div class="wrap ev-grid">
    <div>
      <div class="sec-head">
        <div><span class="rule" aria-hidden="true"></span><h2 id="ev-h">Upcoming events</h2><p>Fees, CPE hours and seats are on each event page.</p>{updated_line()}</div>
        <div class="seg" role="tablist" aria-label="Events for" data-tabs>
          <button role="tab" id="et-m" aria-controls="evp-m" aria-selected="true">Members {count_badge("cnt", "members")}</button>
          <button role="tab" id="et-s" aria-controls="evp-s" aria-selected="false" tabindex="-1">Students {count_badge("cnt", "students")}</button>
        </div>
      </div>
      <div id="evp-m" role="tabpanel" aria-labelledby="et-m"><ul class="ev-list" id="ev-members">{event_list(False)}</ul></div>
      <div id="evp-s" role="tabpanel" aria-labelledby="et-s" hidden><ul class="ev-list" id="ev-students">{event_list(True)}</ul></div>
      <p class="ev-note"><span>Register up to 5 people in one go, with your firm's GST details on the invoice.</span><a class="more" href="{PORTAL}">All events {ic("right")}</a></p>
    </div>
    <aside class="side">
      <div class="card"><h3>ICAI quick links</h3><div class="ql">{quick}</div></div>
      <div class="card sub-card"><h3>Branch updates by email</h3><p>Members can subscribe to UPDATES e-subscription for programmes and professional updates from the branch.</p><a class="btn btn-primary" href="updates-subscription.html">Subscribe now</a></div>
      <div class="card"><h3>Need help?</h3><ul class="helpl">
        <li><a href="tel:+918043944868">{ic("phone")}Call 080 4394 4868</a></li>
        <li><a href="mailto:bangalore@icai.org">{ic("mail")}bangalore@icai.org</a></li>
        <li><a href="https://help.icai.org/">{ic("help")}Raise a query on eSahaayataa</a></li>
      </ul></div>
    </aside>
  </div>
</section>

{chair_section(H, chair)}<section class="stats" aria-label="The branch in numbers">
  <div class="wrap">
    {stats_html()}
  </div>
</section>

<section id="notices" aria-labelledby="nb-h">
  <div class="wrap">
    <div class="sec-head"><div><span class="rule" aria-hidden="true"></span><h2 id="nb-h">News and notices</h2><p>Announcements, calls for applications, forms and the branch newsletter.</p></div></div>
    <div class="nc">
      <div>
        {news_card}
        <ul class="notices">{notices}</ul>
      </div>
      <div class="courses">
        <h3>Courses for CA students</h3>
        <p>Mandatory training at the branch's Bengaluru centres.</p>
        <ul>{courses}</ul>
        <p class="foot">Registration and certificates are on ICAI's <a href="https://www.icaionlineregistration.org/">online registration portal</a>.</p>
      </div>
    </div>
  </div>
</section>

<section class="people-sec" aria-labelledby="ob-h">
  <div class="wrap">
    <div class="sec-head"><div><span class="rule" aria-hidden="true"></span><h2 id="ob-h">Office bearers, {term}</h2><p>The Managing Committee leads the branch's programmes and services.</p></div><a class="more" href="committee.html">Full Managing Committee {ic("right")}</a></div>
    <div class="people">{people}</div>
  </div>
</section>

<section aria-labelledby="ct-h">
  <div class="wrap">
    <div class="sec-head"><div><span class="rule" aria-hidden="true"></span><h2 id="ct-h">Our centres</h2><p>Three centres across Bengaluru for members and students.</p></div><a class="more" href="contact.html">Contact the branch {ic("right")}</a></div>
    <div class="centres">{centres}</div>
  </div>
</section>'''
    page('index.html', f'{BRANCH} | {INST}', 'The largest branch of ICAI: seminars, study circles, CPE, student courses and notices for Chartered Accountants in Bengaluru.', 'home', body, events=True)


# Inner pages live in website_pages.py and share the helpers above.
exec((Path(__file__).with_name('website_pages.py')).read_text(encoding='utf-8'))

def write_data_files():
    """config.js: where the portal is. events.js: fallback events, shown until the live list arrives."""
    cfg = {'SITE_PORTAL': PORTAL, 'SITE_PORTAL_API': PORTAL_API, 'SITE_PORTAL_ROUTER': PORTAL_ROUTER, 'SITE_QUERY_API': '' if QUERY_FORM == 'demo' else '/api/query', 'SITE_FORMS_API': '' if QUERY_FORM == 'demo' else '/api'}
    (OUT / 'js-on.js').write_text("// Marks the page as scripted before it paints, so animated parts start hidden.\ndocument.documentElement.classList.add('js')\n", encoding='utf-8')
    (OUT / 'config.js').write_text('// Made by tools/build_website.py. Do not edit by hand.\n' + ''.join(f'window.{k} = {json.dumps(v)}\n' for k, v in cfg.items()), encoding='utf-8')
    slim = [{k: v for k, v in x.items() if k[0] != '_'} for x in EVENTS + past_for(False) + past_for(True)]
    (OUT / 'events.js').write_text('// Fallback copy of the portal events, made by tools/build_website.py. The live list replaces it.\nwindow.SITE_EVENTS = ' + json.dumps(slim, ensure_ascii=False) + '\n', encoding='utf-8')


def not_found():
    """404 page. Old links like /home/suggestion land here, so it uses <base href="/"> to load its files from the root."""
    body = f'''<section class="wrap" style="padding-top:72px;padding-bottom:96px">
  <div style="max-width:640px"><h1 style="margin-bottom:12px">This page is not here</h1>
  <p style="margin-bottom:24px">The branch moved to a new website, so some old links no longer work. The page you want is probably one of these.</p>
  <p style="display:flex;flex-wrap:wrap;gap:12px"><a class="btn btn-primary" href="index.html">Home page</a><a class="btn btn-ghost" href="{e(PORTAL)}">Register for an event</a><a class="btn btn-ghost" href="contact.html">Contact the branch</a></p></div>
</section>'''
    page('404.html', f'Page not found | {BRANCH}', 'This page is not on the new website.', '', body)
    p = OUT / '404.html'
    t = p.read_text().replace('<head>', '<head>\n<base href="/">', 1)
    t = re.sub(r'<link rel="canonical"[^>]*>\n', '', t)
    p.write_text(t, encoding='utf-8')


def search_files():
    """robots.txt and sitemap.xml. Test copies (INDEX=no) tell search engines to stay away."""
    if not INDEX:
        (OUT / 'robots.txt').write_text('User-agent: *\nDisallow: /\n', encoding='utf-8')
        (OUT / 'sitemap.xml').unlink(missing_ok=True)
        return
    book = os.environ.get('SITE_LASTMOD')
    seen = json.loads(Path(book).read_text()) if book and Path(book).exists() else {}
    urls = ''
    for n in sorted(PAGES):
        if n in NOINDEX:
            continue
        # A page counts as changed only when its own text or pictures change, not when the event list moves on.
        text = re.sub(r'<ul class="ev-list".*?</ul>|<ul id="week-list">.*?</ul>|<div class="ev-months".*?(?=<div class="act-row")', '', PAGES[n], flags=re.S)
        h = hashlib.sha256(text.encode()).hexdigest()[:16]
        if seen.get(n, [''])[0] != h:
            seen[n] = [h, TODAY]
        pics = dict.fromkeys(x for x in re.findall(r'<img [^>]*?src="([^"]+)"', PAGES[n]) if not x.startswith(('img/people/chatgpt', 'data:')))
        urls += f'  <url><loc>{page_url(n)}</loc>' + (f'<lastmod>{seen[n][1]}</lastmod>' if book else '') + ''.join(f'<image:image><image:loc>{SITE_URL}/{x}</image:loc></image:image>' for x in pics) + '</url>\n'
    if book:
        Path(book).write_text(json.dumps(seen))
    (OUT / 'sitemap.xml').write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n{urls}</urlset>\n', encoding='utf-8')
    (OUT / 'robots.txt').write_text(f'User-agent: *\nAllow: /\nSitemap: {SITE_URL}/sitemap.xml\n', encoding='utf-8')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    write_data_files()
    home()
    not_found()
    build_inner()
    search_files()
    print('built', sorted(p.name for p in OUT.glob('*.html')))
