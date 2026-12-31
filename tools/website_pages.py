# ---------- inner pages (run inside build_website.py, which loads the content into D) ----------


def plain(t):
    """Escaped text, with **bold**."""
    return re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', e(t))


def inline(t):
    """Escape text, then turn **bold** and [label](link) into HTML. Nothing else can get through."""
    out, pos = [], 0
    for m in re.finditer(r'\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)', t):
        out.append(plain(t[pos:m.start()]))
        out.append(f'<a href="{e(url(m.group(2)))}">{plain(m.group(1))}</a>')
        pos = m.end()
    out.append(plain(t[pos:]))
    return ''.join(out).strip()


def md(text):
    """Page text to HTML: ## and ### headings, "- " lists, | tables |, "> " quotes, everything else a paragraph."""
    html_out, lst, table, quote = [], [], [], []

    def flush():
        nonlocal lst, table, quote
        if lst:
            html_out.append('<ul>' + ''.join(f'<li>{x}</li>' for x in lst) + '</ul>')
        if table:
            head_row, *rows = table
            th = ''.join(f'<th scope="col">{inline(c)}</th>' for c in head_row)
            body = ''.join('<tr>' + ''.join(f'<td>{inline(c)}</td>' for c in r) + '</tr>' for r in rows)
            html_out.append(f'<div class="tbl"><table><thead><tr>{th}</tr></thead><tbody>{body}</tbody></table></div>')
        if quote:
            lang = ' lang="sa"' if re.search(r'[\u0900-\u097F]', quote[0]) else ''
            cap = f'<figcaption><i>{"<br>".join(quote[1:])}</i></figcaption>' if quote[1:] else ''
            html_out.append(f'<figure class="shloka"><blockquote{lang}>{quote[0]}</blockquote>{cap}</figure>')
        lst, table, quote = [], [], []

    kind = ''
    for line in text.split('\n'):
        l = line.strip()
        now = 'table' if l.startswith('|') else 'list' if l.startswith('- ') else 'quote' if l.startswith('> ') else ''
        if now != kind:
            flush()
            kind = now
        if not l:
            continue
        if now == 'table':
            cells = [c.strip() for c in l.strip('|').split('|')]
            if not all(re.fullmatch(r':?-{2,}:?', c) for c in cells):
                table.append(cells)
        elif now == 'list':
            lst.append(inline(l[2:]))
        elif now == 'quote':
            quote.append(inline(l[2:]))
        elif l.startswith('### '):
            html_out.append(f'<h3>{inline(l[4:])}</h3>')
        elif l.startswith(('## ', '# ')):
            html_out.append(f'<h2>{inline(l.lstrip("# "))}</h2>')
        else:
            html_out.append(f'<p>{inline(l)}</p>')
    flush()
    return '\n'.join(html_out)


# Google Maps frames for the three centres
MAP_VN = 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3259.322533403181!2d77.59414872139298!3d12.991801175874766!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bae1642d2628a1b%3A0xbc9a40273ffd1a64!2sThe+Institute+of+Chartered+Accountants+of+India!5e0!3m2!1sen!2sin!4v1527943540319'
MAP_BG = 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3888.498416268584!2d77.57022195016418!3d12.939926990831944!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bae158d90be0e45%3A0xa4469d2c68b8e12!2sBangalore+Branch+of+SIRC+of+ICAI!5e0!3m2!1sen!2sin!4v1532935811273'
MAP_RC = 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d5335.248578219241!2d77.5785608943226!3d12.983883039835677!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bae161404ba8359%3A0x19ad659118583050!2sBangalore+ICAI!5e0!3m2!1sen!2sin!4v1532935872247'

# Section navigation shown beside inner pages
GROUPS = {
    'about': ('About the branch', [('About the branch', 'about.html'), ('Managing Committee', 'committee.html'), ('Roll of Honour', 'roll-of-honour.html'),
                                   ("Chairperson's desk", 'chairperson.html'), ('Media corner', 'media.html'), ('Gallery', 'gallery.html')]),
    'members': ('For members', [('Members events', 'member-events.html'), ('UPDATES e-subscription', 'updates-subscription.html'), ('Management Development', 'mdp.html'), ('Finance for Non-Finance Executives', 'fnfe.html'),
                                ('Member courses', 'member-courses.html'), ('E-payment terms', 'payment-terms.html'), ('Privacy policy', 'privacy-policy.html'),
                                ('Cancellation policy', 'cancellation-policy.html'), ('Refund policy', 'refund-policy.html')]),
    'sicasa': ('SICASA', [('About SICASA', 'sicasa.html'), ("Chairman's message", 'sicasa-message.html'), ('SICASA newsletters', 'sicasa-newsletters.html'),
                          ('Students events', 'student-events.html')]),
    'itt': ('IT Training (ITT)', [('About the course', 'itt.html'), ('Registration', 'itt-registration.html'), ('Results', 'itt-results.html'),
                                  ('Certificate', 'itt-certificate.html'), ('Module test and exam', 'itt-module-test.html')]),
    'ait': ('Advanced ITT', [('About the course', 'advanced-itt.html'), ('Registration', 'ait-registration.html'), ('Re-test', 'ait-retest.html'),
                             ('Certificate', 'ait-certificate.html')]),
    'courses': ('Student courses', [('IT Training (ITT)', 'itt.html'), ('Advanced ITT', 'advanced-itt.html'), ('Orientation Course', 'orientation.html'),
                                    ('MCS course', 'mcs.html')]),
    'library': ('Library', [('Branch newsletters', 'newsletters.html'), ('SICASA newsletters', 'sicasa-newsletters.html'), ('Background materials', 'background-materials.html'),
                            ('Annual reports', 'annual-reports.html'), ('Activity reports', 'activity-reports.html'), ('ICAI Tube', 'icai-tube.html'), ('Live TV', 'live-tv.html')]),
    'contact': ('Contact', [('Contact us', 'contact.html'), ('Branch contacts', 'branch-contacts.html')]),
}

HELPCARD = f'''<div class="card help-card"><h3>Need help?</h3><ul class="helpl">
  <li><a href="tel:+918043944868">{ic("phone")}080 4394 4868 / 876</a></li>
  <li><a href="mailto:bangalore@icai.org">{ic("mail")}bangalore@icai.org</a></li>
  <li><a href="branch-contacts.html">{ic("users")}Branch contacts</a></li>
</ul></div>'''


def subnav(group, current):
    title, items = GROUPS[group]
    li = ''.join(f'<li><a href="{h}"{" aria-current=page" if h == current else ""}>{e(t)}{ic("right")}</a></li>' for t, h in items)
    return f'<nav class="card subnav" aria-label="{e(title)}"><h3>{e(title)}</h3><ul>{li}</ul></nav>'


def hero(title, crumbs, intro, kick='', ctas=(), tone='indigo', art=''):
    CRUMBS[:] = crumbs
    trail = '<a href="index.html">Home</a>' + ''.join(
        f'<span aria-hidden="true">/</span>' + (f'<a href="{h}">{e(t)}</a>' if h else f'<span>{e(t)}</span>') for t, h in crumbs)
    btns = ''.join(f'<a class="btn {"btn-grad" if i == 0 else "btn-glass"}" href="{e(h)}">{e(t)}</a>' for i, (t, h) in enumerate(ctas))
    return f'''<div class="band t-{tone}{" has-art" if art else ""}"><div class="blobs" aria-hidden="true"><i></i><i></i><i></i></div><div class="grid-bg" aria-hidden="true"></div>
<div class="wrap"><div class="band-in"><div><nav class="crumbs" aria-label="Breadcrumb">{trail}</nav>
{f'<span class="s-kick">{e(kick)}</span>' if kick else ''}<h1>{e(title)}</h1><p>{e(intro)}</p>{f'<div class="s-btns">{btns}</div>' if btns else ''}</div>{art}</div></div></div>'''


def layout(main, group, current, extra_side=''):
    if '<h2' not in main.split('<aside')[0]:
        main = f'<h2 class="sr-only">{e(next((t for t, h in GROUPS[group][1] if h == current), "Details"))}</h2>' + main
    return f'''<section class="inner"><div class="wrap with-side"><div class="main-col">{main}</div>
<aside class="side-col">{subnav(group, current)}{extra_side}{HELPCARD}</aside></div></section>'''


def facts(items, fee=''):
    rows = [(x['label'], x['value']) for x in items] + ([('Fee', f'Rs. {fee} per student')] if fee else [])
    return '<ul class="kfacts">' + ''.join(f'<li><span>{e(a)}</span><b>{e(b)}</b></li>' for a, b in rows) + '</ul>' if rows else ''


def ctas(*items):
    return '<div class="act-row">' + ''.join(f'<a class="btn {"btn-primary" if i == 0 else "btn-ghost"}" href="{e(h)}">{e(t)}</a>' for i, (t, h) in enumerate(items)) + '</div>'


def note(text, tone=''):
    if not text:
        return ''
    return f'<div class="callout {tone}">{ic("help")}<div>{text}</div></div>'


def figimg(im, alt, cls='', lazy=True):
    return f'<img class="{cls}" src="{e(im["src"])}" alt="{e(alt)}" width="{int(im["w"])}" height="{int(im["h"])}"{" loading=lazy" if lazy else ""} decoding="async">'


def files(items):
    """List of downloads: title and link, and the file's summary when it has one."""
    def one(x):
        doc_ld(x['title'], x['link'])
        low = x['link'].lower()
        tag = '<small class=pdf>PDF</small>' if low.endswith('.pdf') else '<small class=pdf>PPTX</small>' if low.endswith('.pptx') else ''
        return f'<li><a href="{e(url(x["link"]))}"{" download" if low.endswith(".pptx") else ""}>{ic("file")}<span>{e(x["title"])}{doc_summary(x["link"])}</span>{tag}</a></li>'
    return '<ul class="course-list">' + ''.join(one(x) for x in items) + '</ul>'


# ---------- About ----------
def centres_html(maps=False):
    rows = [('Vasanth Nagar (ICAI Bhawan)', 'ICAI Bhawan, 16/O Millers Tank Bed Area, Vasanth Nagar, Bengaluru 560052', '080 4394 4868', MAP_VN, CENTRES[0][3]),
            ('Basavanagudi (South Centre)', 'Sanjay Towers, 216 Subbarama Chetty Road, Basavanagudi, Bengaluru 560004', '080 2662 1434', MAP_BG, CENTRES[1][3]),
            ('Race Course Road Centre', '29/1 Race Course Road, Gandhi Nagar, Bengaluru 560002', '080 4092 9607', MAP_RC, CENTRES[2][3])]
    out = []
    for n, a, ph, mp, dl in rows:
        tel = '+91' + ph.replace(' ', '')[1:]
        frame = f'<div class="map-frame"><iframe src="{e(mp)}" title="Map of {e(n)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div>' if maps else ''
        out.append(f'<div class="centre{" with-map" if maps else ""}">{frame}<span class="pin">{ic("pin")}</span><h3>{e(n)}</h3><p>{e(a)}</p><p><a href="tel:{tel}">{ph}</a></p><a class="more" href="{e(dl)}">Get directions {ic("right")}</a></div>')
    return '<div class="centres">' + ''.join(out) + '</div>'


def about():
    H = D['home']
    tl = ''.join(f'<li><span class="tl-tag">{e(s["tag"])}</span><h3>{e(s["title"])}</h3><p>{e(s["text"])}</p></li>' for s in D['pAbout']['story'])
    do = [('Conferences', 'Large gatherings on current professional topics.', 'users'), ('Seminars', 'Focused sessions for members and students.', 'mic'),
          ('Workshops', 'Hands-on learning across new areas of practice.', 'laptop'), ('Teleconferences', 'Learning that reaches members wherever they are.', 'tv'),
          ('Study circle meetings', 'Regular discussion and dialogue among peers.', 'book')]
    cards = ''.join(f'<div class="task"><span class="ic">{ic(icon)}</span><span><b>{e(t)}</b><small>{e(s)}</small></span></div>' for t, s, icon in do)
    body = hero('About the branch', [('About', None)], 'The home of learning for Chartered Accountants in Bengaluru, and the largest branch of ICAI.',
                kick='Southern India Regional Council, since 1962', ctas=[('Read our story', '#story'), ('What we do', '#do')]) + f'''
<section id="story" aria-labelledby="st-h"><div class="wrap story">
  <div class="story-photos">
    <figure class="ph-a">{figimg({'src': 'img/branch-office-bearers.webp', 'w': 1000, 'h': 890}, 'Office bearers of the branch outside the branch building')}<figcaption>Office bearers outside the branch building</figcaption></figure>
    <figure class="ph-b">{figimg({'src': 'img/icai-bhawan.webp', 'w': 760, 'h': 741}, 'ICAI Bhawan, the branch building in Vasanth Nagar')}</figure>
  </div>
  <div><span class="rule" aria-hidden="true"></span><h2 id="st-h">Welcome to ICAI Bengaluru Branch (SIRC)</h2><ol class="timeline">{tl}</ol></div>
</div></section>
<section class="stats solo" aria-label="The branch in numbers"><div class="wrap">
  {stats_html()}
</div></section>
<section class="events-sec" id="do" aria-labelledby="do-h"><div class="wrap">
  <div class="sec-head"><div><span class="rule" aria-hidden="true"></span><h2 id="do-h">Learning for the CA community, all year round</h2><p>The branch runs programmes on topics of current professional interest for Chartered Accountants and students.</p></div></div>
  <div class="do five">{cards}</div>
</div></section>
<section aria-labelledby="ce-h"><div class="wrap">
  <div class="sec-head"><div><span class="rule" aria-hidden="true"></span><h2 id="ce-h">Our centres</h2></div><a class="more" href="contact.html">Contact the branch {ic("right")}</a></div>
  {centres_html()}
</div></section>'''
    page('about.html', f'About the branch | {BRANCH}', 'History of ICAI Bengaluru Branch (SIRC), set up in 1962, and what it does for members and students.', 'about', body)


def committee():
    term = D['home']['term']

    def card(m, grp=''):
        ph = figimg(m['photo'], file_alt(m['photo']) or 'CA. ' + m['name']) if m.get('photo') else f'<span class="ph-none" aria-hidden="true">{e(initials(m["name"]))}</span>'
        return f'<article class="pcard" data-grp="{grp}"><div class="pcard-ph">{ph}</div><div class="pcard-tx"><span class="role">{e(m["role"])}</span><h3>CA. {e(m["name"])}</h3></div></article>'
    bear = ''.join(card(m) for m in D['committee'] if m['group'] == 'bearer')
    others = [m for m in D['committee'] if m['group'] != 'bearer']
    n_s = sum(m['group'] == 'sicasa' for m in others)
    oth = ''.join(card(m, m['group']) for m in others)
    body = hero(f'Managing Committee, {term}', [('About', 'about.html'), ('Managing Committee', None)], 'The elected committee that leads the branch, its programmes and its services for the year.',
                kick=f'Term {term}', ctas=[('Meet the team', '#ob'), ("Chairperson's message", 'chairperson.html')]) + f'''
<section id="ob" aria-labelledby="ob-h"><div class="wrap">
  <div class="sec-head"><div><span class="rule" aria-hidden="true"></span><h2 id="ob-h">Office bearers</h2><p>The office bearers run the branch day to day.</p></div></div>
  <div class="pgrid">{bear}</div>
</div></section>
<section class="people-sec" aria-labelledby="mm-h"><div class="wrap">
  <div class="sec-head"><div><span class="rule" aria-hidden="true"></span><h2 id="mm-h">Committee and SICASA</h2><p>Filter the list to find the right person quickly.</p></div>
    <div class="seg chips-f" data-filter="#mm-grid" role="group" aria-label="Filter members"><button type="button" aria-pressed="true" data-f="">All <span class="cnt">{len(others)}</span></button><button type="button" aria-pressed="false" data-f="sicasa">SICASA <span class="cnt">{n_s}</span></button><button type="button" aria-pressed="false" data-f="committee">Committee <span class="cnt">{len(others) - n_s}</span></button></div></div>
  <div class="pgrid" id="mm-grid">{oth}</div>
  <p class="people-note">Names and roles as listed by ICAI on <a href="https://bengaluru.icai.org/ClntAbout/Office_Bearers">bengaluru.icai.org</a>. Contact the branch office to reach a committee member.</p>
</div></section>'''
    page('committee.html', f'Managing Committee | {BRANCH}', f'Office bearers and members of the Managing Committee of ICAI Bengaluru Branch (SIRC) for {term}.', 'about', body)


def roll():
    rows = []
    for r in D['roll']:
        per = r['period']
        star = per.startswith('*')
        per = per.lstrip('*')
        rows.append(f'<tr><td class="per"><span>{e(per)}{"<sup>*</sup>" if star else ""}</span></td><td data-label="Chairman">{e(r["chair"])}</td><td data-label="Secretary">{e(r["secretary"]) or "<span class=muted>Not listed</span>"}</td></tr>')
    main = f'''<div class="tool-row"><label class="search">{ic("search")}<span class="sr-only">Search the roll</span><input type="search" placeholder="Search by name or year" data-search="#roll-t tbody tr"></label><span class="muted count" data-count-of="#roll-t tbody tr">{len(rows)} terms</span></div>
<div class="tbl roll"><table id="roll-t"><caption class="sr-only">Chairmen and Secretaries of the branch since 1962</caption><thead><tr><th scope="col">Term</th><th scope="col">Chairman</th><th scope="col">Secretary</th></tr></thead><tbody>{"".join(rows)}</tbody></table></div>
<p class="empty-msg" hidden>No names match your search.</p>
<p class="muted small">Newest first. An asterisk marks terms shown that way in the branch's records.</p>'''
    body = hero('Roll of Honour', [('About', 'about.html'), ('Roll of Honour', None)], 'The Chairmen and Secretaries who have led the branch since 1962.',
                kick='Since 1962', tone='gold') + layout(main, 'about', 'roll-of-honour.html')
    page('roll-of-honour.html', f'Roll of Honour | {BRANCH}', 'Chairmen and Secretaries of ICAI Bengaluru Branch (SIRC) from 1962 to date.', 'about', body)


def chairperson():
    L = D['chairperson']
    photo = figimg(L['photo'], file_alt(L['photo']) or 'CA. ' + L['name'], 'lh-ph', lazy=False) if L.get('photo') else ''
    main = f'''<article class="letter">
  <header class="letter-head">{photo}<div><span class="role">{e(L["role"])}</span><h2>CA. {e(L["name"])}</h2><p class="muted">{e(L["source"])}</p></div></header>
  <div class="prose letter-body">{md(L["letter"])}</div>
  <p class="sign">Yours,<br><b>CA. {e(L["name"])}</b><br>{e(L["role"])}</p>
</article>'''
    body = hero("Chairperson's communique", [('About', 'about.html'), ("Chairperson's desk", None)], L['intro'],
                kick=L['kick'], ctas=[('Read the letter', '#letter'), ('Meet the committee', 'committee.html')], tone='rose') + layout(f'<div id="letter">{main}</div>', 'about', 'chairperson.html')
    page('chairperson.html', f"Chairperson's desk | {BRANCH}", "The Chairperson's communique to members of ICAI Bengaluru Branch (SIRC).", 'about', body)


def media():
    papers = sorted({m['paper'] for m in D['media']})
    chips = '<button type="button" aria-pressed="true" data-f="">All</button>' + ''.join(f'<button type="button" aria-pressed="false" data-f="{e(p)}">{e(p)}</button>' for p in papers)

    def clip(m):
        day = nice_date(m['date'])
        return f'<a class="clip" href="{e(m["image"]["src"])}" data-lb data-cap="{e(m["paper"])}, {day}" data-grp="{e(m["paper"])}">{figimg(m["image"], m.get("alt") or file_alt(m["image"]) or (m["paper"] + " clipping, " + day))}<span class="clip-tx"><b>{e(m["paper"])}</b><small>{day}</small></span></a>'
    cards = ''.join(clip(m) for m in D['media'])
    body = hero('Media corner', [('About', 'about.html'), ('Media corner', None)], 'The branch in the press: newspaper clippings from Deccan Herald, Times of India and more.',
                kick='In the news', tone='teal') + f'''
<section aria-label="Clippings"><div class="wrap">
  <div class="tool-row"><div class="seg chips-f" data-filter="#clips" role="group" aria-label="Filter by newspaper">{chips}</div><span class="muted count">{len(D["media"])} clippings</span></div>
  <div class="clips" id="clips">{cards}</div>
</div></section>'''
    page('media.html', f'Media corner | {BRANCH}', 'Newspaper coverage of ICAI Bengaluru Branch (SIRC).', 'about', body)


def album_slug(title, used):
    """Short address for an album page, made from its name: gallery-convocation-2023."""
    base = re.sub(r'-+', '-', re.sub(r'[^a-z0-9]+', '-', title.lower())).strip('-')[:60].rstrip('-') or 'album'
    slug, n = base, 2
    while slug in used:
        slug, n = f'{base}-{n}', n + 1
    used.add(slug)
    return f'gallery-{slug}.html'


def album_list():
    """Each gallery entry is an album: a cover, a name, optional words about the event, and its photos."""
    used, out = set(), []
    for g in D['gallery']:
        pics = [{'image': g['image'], 'alt': g.get('alt') or ''}] + [x for x in g.get('photos', []) if x.get('image')]
        out.append({**g, 'page': album_slug(g['caption'], used), 'pics': pics})
    return out


def gallery():
    albums = album_list()
    cards = ''.join(f'<a class="alb" href="{a["page"]}" data-text="{e(a["caption"].lower())}"><span class="alb-cv">{figimg(a["image"], "")}<span class="alb-n" aria-hidden="true">{ic("layers")}{len(a["pics"])}</span></span>'
                    f'<span class="alb-tx"><b>{e(a["caption"])}</b><small>{len(a["pics"])} photo{"s" if len(a["pics"]) != 1 else ""}</small></span></a>' for a in albums)
    total = sum(len(a['pics']) for a in albums)
    body = hero('Branch gallery', [('About', 'about.html'), ('Gallery', None)], f'Seminars, conferences, celebrations and milestones: the branch in pictures. {len(albums)} albums, {total} photos.',
                kick='Photo albums', tone='violet') + f'''
<section aria-label="Photo albums"><div class="wrap">
  <div class="tool-row"><label class="search">{ic("search")}<span class="sr-only">Search albums</span><input type="search" placeholder="Search by event or name" data-search="#gal .alb"></label><span class="muted count" data-count-of="#gal .alb">{len(albums)} albums</span></div>
  <div class="albs" id="gal">{cards}</div>
  <p class="empty-msg" hidden>No albums match your search.</p>
</div></section>'''
    page('gallery.html', f'Gallery | {BRANCH}', 'Photos from programmes and events of ICAI Bengaluru Branch (SIRC).', 'about', body)
    for i, a in enumerate(albums):
        name, n = a['caption'], len(a['pics'])
        about = a.get('text') or f'{n} photo{"s" if n != 1 else ""} from the Branch.'
        # Google shows about 60 characters of a title: the album name, cut at a word, then the Branch
        t = name if len(name) <= 42 else name[:41].rsplit(' ', 1)[0].rstrip(' ,.-:') + '...'
        k = 2
        while any(v[0] == t + S for v in SEO.values()):
            t = (name if len(name) <= 38 else name[:37].rsplit(' ', 1)[0].rstrip(' ,.-:') + '...') + f' ({k})'; k += 1
        SEO[a['page']] = (t + S, (a.get('text') or f'Photos of {name}, at ICAI Bengaluru Branch (SIRC).')[:158])
        pics = ''.join(f'<a class="gi" href="{e(x["image"]["src"])}" data-lb data-cap="{e(name)}">{figimg(x["image"], x.get("alt") or file_alt(x["image"]) or f"{name}, photo {k} of {n}")}</a>' for k, x in enumerate(a['pics'], 1))
        nav = []
        if i:
            nav.append(f'<a class="btn btn-ghost btn-sm" href="{albums[i - 1]["page"]}">{ic("left")}Newer Album<span class="sr-only">: {e(albums[i - 1]["caption"])}</span></a>')
        if i + 1 < len(albums):
            nav.append(f'<a class="btn btn-ghost btn-sm" href="{albums[i + 1]["page"]}">Older Album{ic("right")}<span class="sr-only">: {e(albums[i + 1]["caption"])}</span></a>')
        short = name if len(name) <= 40 else name[:38].rsplit(' ', 1)[0] + '...'
        body = hero(name, [('About', 'about.html'), ('Gallery', 'gallery.html'), (short, None)], about, kick='Photo album', tone='violet') + f'''
<section aria-label="Photos"><div class="wrap">
  <div class="gal">{pics}</div>
  <div class="act-row album-nav"><a class="btn btn-primary btn-sm" href="gallery.html">{ic("layers")}All Albums</a>{"".join(nav)}</div>
</div></section>'''
        page(a['page'], f'{name} | Gallery | {BRANCH}', SEO[a['page']][1], 'about', body)


# ---------- Members ----------
# Shown on the Members events page, so members find the e-subscription page (like Ahmedabad's)
SUBSCRIBE_NOTE = f'<div class="callout sub-note">{ic("mail")}<div><b>Get branch updates by email.</b> Programmes, professional updates and announcements, straight to your inbox. <a href="updates-subscription.html">Subscribe to UPDATES e-subscription</a>. Already subscribed? Use the same page to update your contact details.</div></div>'


def subscription():
    """UPDATES e-subscription: members sign up for branch updates, or update their details. Modelled on ICAI Ahmedabad's page.
    It sends to the form service (admin/src/forms.js, /api/subscribe), which checks a picture captcha."""
    def fld(id_, label, kind='text', req=True, hint='', attrs='', full=False):
        star = '<span class="req" aria-hidden="true">*</span>' if req else ' <span class="opt">(optional)</span>'
        h = f'<small class="hint" id="s-{id_}-h">{hint}</small>' if hint else ''
        ctrl = (f'<textarea id="s-{id_}" name="{id_}" rows="3"{" required" if req else ""} aria-describedby="s-{id_}-e{" s-" + id_ + "-h" if hint else ""}" {attrs}></textarea>' if kind == 'textarea'
                else f'<input id="s-{id_}" name="{id_}" type="{kind}"{" required" if req else ""} aria-describedby="s-{id_}-e{" s-" + id_ + "-h" if hint else ""}" {attrs}>')
        return f'<div class="fld{" full" if full else ""}"><label for="s-{id_}">{label}{star}</label>{ctrl}{h}<small class="err" id="s-{id_}-e" role="alert"></small></div>'
    form = f'''<form class="mform subform" novalidate>
{fld("membershipNo", "Membership No.", attrs='inputmode="numeric" maxlength="14" autocomplete="off"', hint="6 digits, as on your ICAI membership")}
{fld("surname", "Surname", attrs='maxlength="60" autocomplete="family-name"')}
{fld("firstName", "First Name", attrs='maxlength="60" autocomplete="given-name"')}
{fld("middleName", "Middle Name", req=False, attrs='maxlength="60" autocomplete="additional-name"')}
{fld("address", "Professional Address as per ICAI Record", kind="textarea", attrs='maxlength="300" autocomplete="street-address"', full=True)}
{fld("city", "Professional City as per ICAI Record", attrs='maxlength="60" autocomplete="address-level2"')}
{fld("mobile", "Mobile No.", kind="tel", attrs='maxlength="16" inputmode="tel" autocomplete="tel"', hint="Preferably WhatsApp enabled")}
{fld("email", "Email-Id", kind="email", attrs='maxlength="120" autocomplete="email"', hint="Preferably Gmail", full=False)}
<div class="full"><table class="sub-tbl"><caption class="sr-only">Updates you want</caption><thead><tr><th scope="col">Tick</th><th scope="col">Sr. No.</th><th scope="col">Subscription</th></tr></thead>
<tbody><tr><td><input id="s-emailUpdates" name="emailUpdates" type="checkbox" checked></td><td>1</td><td><label for="s-emailUpdates">ICAI Bengaluru Updates via Email</label></td></tr></tbody></table></div>
<div class="full consent"><input id="s-consent" name="consent" type="checkbox" required aria-describedby="s-consent-e"><label for="s-consent">I agree that {BRANCH} may use my email address and mobile number to send me official communications, updates and notifications. I declare that I am a member of {BRANCH}.<span class="req" aria-hidden="true">*</span></label><small class="err" id="s-consent-e" role="alert"></small></div>
<div class="full cap"><span class="cap-l" id="s-cap-l">Type the letters you see in the picture<span class="req" aria-hidden="true">*</span></span>
<div class="cap-row"><img class="cap-img" alt="Picture of letters to type. If you cannot read it, choose New picture." width="220" height="70" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" hidden><button class="btn btn-ghost cap-new" type="button">New picture</button>
<input id="s-captcha" name="captcha" type="text" required maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-labelledby="s-cap-l" aria-describedby="s-captcha-e"></div>
<small class="err" id="s-captcha-e" role="alert"></small>
<small class="hint">Cannot read it? Choose New picture, or email <a href="mailto:bangalore@icai.org">bangalore@icai.org</a> with your details.</small></div>
<div class="hp" aria-hidden="true"><label for="s-website">Leave this empty</label><input id="s-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
<div class="full form-foot"><button class="btn btn-primary" type="submit">Submit</button><p class="form-msg" role="status" aria-live="polite"></p></div>
</form>'''
    main = f'''<div class="prose wide"><h2>About this facility</h2>
<p>This facility keeps members informed, at regular intervals, about changes in the profession and about the branch's programmes. Fill in your details as per ICAI records and tick the updates you want.</p>
<p>Signed up before? Submit the form again with the same membership number to update your mobile number, email or address.</p></div>
{note("The updates are shared for information. The branch, its office bearers, Managing Committee members and contributors do not guarantee that they are accurate or complete.")}
<p class="muted small"><span class="req" aria-hidden="true">*</span> marks fields you must fill in.</p>
{form}
<p class="muted small">To stop the updates, email <a href="mailto:bangalore@icai.org">bangalore@icai.org</a> with your membership number. See the <a href="privacy-policy.html">privacy policy</a> for how the branch uses your details.</p>'''
    body = hero('UPDATES e-subscription', [('Members', None), ('UPDATES e-subscription', None)], 'Get regular updates from the branch by email: programmes, professional updates and announcements.',
                kick='For members of the branch', tone='indigo') + layout(main, 'members', 'updates-subscription.html')
    page('updates-subscription.html', f'UPDATES e-subscription | {BRANCH}', 'Members of ICAI Bengaluru Branch (SIRC) can subscribe to branch updates by email, or update their contact details.', 'members', body)


def events_page(kind):
    is_m = kind == 'members'
    main = f'''<div class="sec-head flat"><div><h2>{"Seminars, study circles and CPE" if is_m else "SICASA and student programmes"}</h2><p>Open events, grouped by month. Fees, CPE hours and seats are on each event page.</p>{updated_line()}</div></div>
{SUBSCRIBE_NOTE if is_m else ""}
<div class="ev-months" data-events-page="{kind}">{event_months(not is_m)}</div>
{ctas(("Open the event portal", PORTAL), ("Contact the branch", "branch-contacts.html"))}'''
    if is_m:
        body = hero('Members events', [('Members', None), ('Events', None)], 'Seminars, study circles and CPE programmes for members of the branch.',
                    kick='Member programmes', ctas=[('Register for an event', PORTAL), ('Know your CPE hours', 'https://cpe.icai.org/')], tone='rose') + layout(main, 'members', 'member-events.html')
        page('member-events.html', f'Members events | {BRANCH}', 'Upcoming seminars, study circles and CPE programmes for members.', 'members', body)
    else:
        body = hero('Students events', [('Students', None), ('Events', None)], 'Events for CA students run by the branch and SICASA.',
                    kick='Calendar of events', ctas=[('Open the event portal', PORTAL)], tone='teal') + layout(main, 'sicasa', 'student-events.html')
        page('student-events.html', f'Students events | {BRANCH}', 'Upcoming SICASA and student events of ICAI Bengaluru Branch (SIRC).', 'students', body)


def mdp():
    main = md(D['pMdp']['text']) + note(inline(D['pMdp']['note']))
    body = hero('Management Development Programmes', [('Members', None), ('MDP', None)], 'Open and in-house programmes for finance and non-finance executives of corporates, PSUs and government organisations.',
                kick='MDP', ctas=[('Contact MDP', 'mailto:blrprogrammes@icai.org'), ('Finance for Non-Finance Executives', 'fnfe.html')], tone='rose') + layout(f'<div class="prose wide">{main}</div>', 'members', 'mdp.html')
    page('mdp.html', f'Management Development Programmes | {BRANCH}', 'Management Development Programmes run by ICAI Bengaluru Branch (SIRC).', 'members', body)


def fnfe():
    F = D['pFnfe']
    btns = [(t, url(F[k])) for t, k in (('Course details', 'details'), ('Register', 'register')) if F.get(k)]
    main = f'''<div class="prose wide">{f'<span class="tag">{e(F["tag"])}</span>' if F.get("tag") else ""}<h2>{e(F["title"])}</h2>{md(F["text"])}</div>
{facts(F["facts"])}
{note(inline(F["note"]))}
{ctas(*btns) if btns else ""}'''
    body = hero('Finance for Non-Finance Executives', [('Members', None), ('FNFE', None)], 'A weekend course on accounts and finance for engineers, doctors, HR staff, administrators and entrepreneurs.',
                kick='A Management Development Programme', tone='rose') + layout(main, 'members', 'fnfe.html')
    page('fnfe.html', f'Finance for Non-Finance Executives | {BRANCH}', 'The FNFE weekend course from ICAI Bengaluru Branch (SIRC).', 'members', body)


def member_courses():
    def lst(xs):
        return '<ul class="course-list">' + ''.join(f'<li><a href="{e(url(x["link"]))}">{ic("award")}<span>{e(x["title"])}</span>{ic("right", "chev")}</a></li>' for x in xs) + '</ul>'
    main = f'''<h2 class="h-sec">Certificate courses for members</h2>{lst(D["pCourses"]["certificate"])}
<h2 class="h-sec">Post qualification courses</h2>{lst(D["pCourses"]["postQualification"])}
{note("Courses are run by ICAI. Each link opens the course list on icai.org, with fees, eligibility and how to enrol.")}'''
    body = hero('Member courses', [('Members', None), ('Member courses', None)], 'Certificate courses for members and post qualification courses offered by ICAI.',
                kick='Courses offered by ICAI', tone='rose') + layout(main, 'members', 'member-courses.html')
    page('member-courses.html', f'Member courses | {BRANCH}', 'ICAI certificate and post qualification courses for members.', 'members', body)


POLICY_HELP = '<p class="muted small">ICAI Bhawan, 16/O Millers Tank Bed Area, Vasanth Nagar, behind Mahaveer Jain Hospital, Bengaluru 560052. Phone <a href="tel:+918043944868">080 4394 4868</a> / 876. Email <a href="mailto:bangalore@icai.org">bangalore@icai.org</a>.</p>'


def policy(fname, key, title, intro):
    main = f'<div class="prose wide policy">{md(D[key]["text"])}</div>{POLICY_HELP}'
    body = hero(title, [('Members', None), (title, None)], intro, kick='Online payments and registration', tone='indigo') + layout(main, 'members', fname)
    page(fname, f'{title} | {BRANCH}', intro, 'members', body)


def policies():
    policy('payment-terms.html', 'pPayment', 'E-payment terms and conditions', 'Please read these terms carefully before you pay online.')
    policy('privacy-policy.html', 'pPrivacy', 'Privacy policy', 'We respect the privacy of those who visit our website.')
    policy('cancellation-policy.html', 'pCancellation', 'Cancellation policy', 'Please read this policy before you register.')
    policy('refund-policy.html', 'pRefund', 'Refund policy', 'Please read this policy before you register.')


# ---------- Students ----------
def sicasa():
    S, term = D['pSicasa'], D['home']['term']
    team = ''.join(f'<article class="scard">{figimg(m["photo"], file_alt(m["photo"]) or m["name"]) if m.get("photo") else ""}<div><span class="role">{e(m["role"])}</span><h3>{e(m["name"])}</h3></div></article>' for m in D['sicasaTeam'])
    act = ''.join(f'<li>{ic("cap")}{e(a)}</li>' for a in S['activities'])
    body = hero('About SICASA', [('Students', None), ('SICASA', None)], 'The students wing of the Southern India Regional Council of ICAI, run from the Bengaluru Branch.',
                kick=f'SICASA {term}', ctas=[('Meet the team', '#team'), ('Students events', 'student-events.html')], tone='teal') + f'''
<section aria-labelledby="sc-h"><div class="wrap split">
  <div class="prose">{md(S["text"]).replace("<h2>", '<h2 id="sc-h">', 1)}</div>
  <div class="card act-card"><h3>What the Bengaluru Branch of SICASA organises</h3><ul class="act-list">{act}</ul></div>
</div></section>
<section class="people-sec" id="team" aria-labelledby="tm-h"><div class="wrap">
  <div class="sec-head"><div><span class="rule" aria-hidden="true"></span><h2 id="tm-h">SICASA Managing Committee {e(term)}</h2><p>{len(D["sicasaTeam"])} students leading SICASA this year.</p></div><a class="more" href="sicasa-message.html">Chairman's message {ic("right")}</a></div>
  <div class="sgrid">{team}</div>
</div></section>'''
    page('sicasa.html', f'About SICASA | {BRANCH}', 'SICASA, the students wing of SIRC of ICAI, at the Bengaluru Branch.', 'students', body)


def sicasa_message():
    S, term = D['sicasaChairman'], D['home']['term']
    photo = figimg(S['photo'], file_alt(S['photo']) or 'CA. ' + S['name'], 'lh-ph', lazy=False) if S.get('photo') else ''
    text = f'''<div class="prose letter-body">{md(S["message"])}</div>
<p class="sign">Yours,<br><b>CA. {e(S["name"])}</b><br>Chairman, SICASA</p>''' if S.get('message', '').strip() else note(f"The Chairman's message for {e(term)} has not been published yet. Meanwhile, see the latest SICASA newsletter and upcoming student events.")
    main = f'''<article class="letter"><header class="letter-head">{photo}<div><span class="role">Chairman, SICASA</span><h2>CA. {e(S["name"])}</h2><p class="muted">Bengaluru Branch of SICASA, {e(term)}</p></div></header>
{text}
{ctas(("SICASA newsletters", "sicasa-newsletters.html"), ("Students events", "student-events.html"))}</article>'''
    body = hero("SICASA Chairman's message", [('Students', None), ('SICASA', 'sicasa.html'), ("Chairman's message", None)], f'A message to students from CA. {S["name"]}, Chairman, SICASA.',
                kick='Driven by learning', tone='teal') + layout(main, 'sicasa', 'sicasa-message.html')
    page('sicasa-message.html', f"SICASA Chairman's message | {BRANCH}", "Message from the Chairman of SICASA, Bengaluru Branch.", 'students', body)


def course_page(fname, group, title, crumbs, intro, kick, main, tone='green', active='students', ctas_=()):
    body = hero(title, crumbs, intro, kick=kick, ctas=ctas_, tone=tone) + layout(main, group, fname)
    page(fname, f'{title} | {BRANCH}', intro, active, body)


REG = 'https://www.icaionlineregistration.org/Admin_Module/Login.aspx'


def itt_pages():
    T, fee = D['pItt'], D['fees']
    links = ''.join(f'<a class="task" href="{h}"><span class="ic">{ic(i)}</span><span><b>{t}</b><small>{s}</small></span></a>' for t, s, h, i in [
        ('Registration', 'Batches, fee and documents to send', 'itt-registration.html', 'cal'), ('Results', 'Search by name or registration number', 'itt-results.html', 'trend'),
        ('Certificate', 'Download it from the Cloud Campus portal', 'itt-certificate.html', 'award'), ('Module test and exam', 'Schedule, rules and study material', 'itt-module-test.html', 'file')])
    main = f'''<div class="prose wide"><h2>ICITSS Information Technology Training: 100 hours for CA students</h2>{md(T["text"])}</div>
{facts(T["facts"], fee["itt"])}
<div class="prose wide"><h3>Highlights of the course</h3><ul>{"".join(f"<li>{inline(x)}</li>" for x in T["highlights"])}</ul></div>
<h2 class="h-sec">Everything about ITT</h2><div class="do two">{links}</div>
<h2 class="h-sec">ITT centres</h2>{centres_html()}'''
    course_page('itt.html', 'itt', 'Information Technology Training (ITT)', [('Students', None), ('ITT', None)], 'The 100-hour ICITSS course on information technology for CA students.',
                'ICITSS', main, ctas_=[('Register on the portal', REG), ('Module test and exam', 'itt-module-test.html')])

    T = D['pIttReg']
    main = f'''<div class="prose wide">{md(T["text"])}</div>
{note(inline(T["notice"]), "warn")}
{facts(T["facts"], fee["itt"])}
<div class="prose wide" id="docs">{md(T["documents"])}</div>
{ctas(("Register on the Cloud Campus portal", REG), ("About the ITT course", "itt.html"))}'''
    course_page('itt-registration.html', 'itt', 'ITT registration', [('Students', None), ('ITT', 'itt.html'), ('Registration', None)], 'Register for ICITSS (ITT) through the Cloud Campus portal.',
                'Registration is open', main, ctas_=[('Register on the portal', REG), ('Documents needed', '#docs')])

    R = D['pResults']
    rs = R['rows'] if R.get('show') else []
    if rs:
        marks, ok = [r['marks'] for r in rs], R['passMark']
        rows = ''.join(f'<tr data-n="{n}" data-m="{r["marks"]:g}" data-name="{e(r["name"].lower())}"><td>{n}</td><td class="reg">{e(r["reg"])}</td><td>{e(r["name"])}<small class="reg-sm">{e(r["reg"])}</small></td><td class="num"><span class="mk{" ok" if r["marks"] >= ok else ""}">{r["marks"]:g}</span></td></tr>' for n, r in enumerate(rs, 1))
        main = f'''<div class="sec-head flat"><div>{f'<span class="tag">{e(R["held"])}</span>' if R.get("held") else ""}<h2>{e(R["title"])}</h2></div></div>
<ul class="kstats"><li><b>{len(rs)}</b><span>Students</span></li><li><b>{max(marks):g}</b><span>Highest score</span></li><li><b>{sum(marks) / len(marks):.1f}</b><span>Average score</span></li><li><b>{sum(1 for m in marks if m >= ok)}</b><span>Scored {ok:g} or more</span></li></ul>
<div class="tool-row"><label class="search">{ic("search")}<span class="sr-only">Search results</span><input type="search" placeholder="Search by name or registration number" data-search="#res-t tbody tr"></label>
<div class="seg" role="group" aria-label="Sort" data-sort="#res-t"><button type="button" aria-pressed="true" data-k="n">Original</button><button type="button" aria-pressed="false" data-k="m">Top score</button><button type="button" aria-pressed="false" data-k="name">A to Z</button></div></div>
<div class="tbl"><table id="res-t"><caption class="sr-only">ITT results, {e(R["title"])}</caption><thead><tr><th scope="col">#</th><th scope="col" class="reg">Registration no.</th><th scope="col">Student name</th><th scope="col" class="num">{e(R["column"] or "Marks")}</th></tr></thead><tbody>{rows}</tbody></table></div>
<p class="empty-msg" hidden>No student matches your search.</p>'''
    else:
        main = note('No results are listed right now. Contact the branch office to ask about your result.') + ctas(('Branch contacts', 'branch-contacts.html'), ('Module test and exam', 'itt-module-test.html'))
    course_page('itt-results.html', 'itt', 'ITT results', [('Students', None), ('ITT', 'itt.html'), ('Results', None)], 'Search your ITT module result by name or registration number.' if rs else 'Module results for ITT batches.',
                R['title'] if rs else 'ICITSS', main, ctas_=[('ITT certificate', 'itt-certificate.html')])

    def cert(fname, group, label, crumb_parent, back):
        main = f'''{note("Your certificate is available online on the <a href='https://www.icaionlineregistration.org/'>icaionlineregistration.org</a> Cloud Campus portal.")}
<h2 class="h-sec">What to do</h2><ol class="steps"><li><b>Log in to the Cloud Campus portal</b><span>Use the button below to open the portal's login page.</span></li><li><b>Fill in the feedback</b><span>Fill in the feedback on the Cloud Campus portal. Your certificate is then available on the same portal.</span></li></ol>
{ctas(("Log in and fill in the feedback", REG), back)}'''
        course_page(fname, group, f'{label} certificate', [('Students', None), crumb_parent, ('Certificate', None)], 'Your certificate is available online on the Cloud Campus portal.',
                    f'{"ICITSS" if group == "itt" else "AICITSS"}, available online', main, ctas_=[('Log in to the portal', REG)])
    cert('itt-certificate.html', 'itt', 'ITT', ('ITT', 'itt.html'), ('ITT results', 'itt-results.html'))

    T = D['pIttExam']
    cols = ('date', 'batch', 'module', 'exam', 'marks')
    sched = ''.join('<tr>' + ''.join(f'<td>{e(r.get(c, ""))}</td>' for c in cols) + '</tr>' for r in T['schedule']) or '<tr><td colspan="5" class="muted">The exam schedule will be updated here.</td></tr>'
    main = f'''{note(inline(T["notice"]), "warn")}
<h2 class="h-sec">Exam schedule</h2><div class="tbl"><table><thead><tr><th scope="col">Date</th><th scope="col">Batch</th><th scope="col">Module 2</th><th scope="col">Online exam</th><th scope="col">Marks</th></tr></thead><tbody>{sched}</tbody></table></div>
<div class="two-col"><div class="card"><h3>Instructions</h3><ul class="dots">{"".join(f"<li>{inline(x)}</li>" for x in T["instructions"])}</ul></div>
<div class="card"><h3>Passing criteria</h3><ul class="kfacts mini">{"".join(f'<li><span>{e(x["label"])}</span><b>{e(x["value"])}</b></li>' for x in T["passing"])}</ul></div></div>
<div class="card venue">{ic("pin")}<div><h3>Venue for the online exam</h3><p>Basavanagudi Branch (South Centre), Sanjay Towers, 216 Subbarama Chetty Road, Bengaluru 560004. Phone <a href="tel:+918026621434">080 2662 1434</a>.</p></div></div>
<h2 class="h-sec" id="subjects">Subjects of ICITSS ITT (PDF files)</h2>{files(T["subjects"])}'''
    course_page('itt-module-test.html', 'itt', 'Module test and online exam', [('Students', None), ('ITT', 'itt.html'), ('Module test', None)], 'Exam dates, instructions and study material for ITT.',
                'ICITSS, ITT exams', main, ctas_=[('Study material', '#subjects')])

    # Advanced ITT
    T = D['pAit']
    main = f'''<div class="prose wide"><h2>Advanced ITT: 100 hours for CA Final students</h2>{md(T["text"])}</div>
{facts(T["facts"], fee["ait"])}
<div class="prose wide"><h3>Highlights of the course</h3><ul>{"".join(f"<li>{inline(x)}</li>" for x in T["highlights"])}</ul></div>
{note(inline(T["note"]))}
<h2 class="h-sec">Advanced ITT centre</h2><div class="card venue">{ic("pin")}<div><h3>Race Course Road Centre</h3><p>29/1 Race Course Road, Gandhi Nagar, Bengaluru 560002, next to SBI. Phone <a href="tel:+918040929607">080 4092 9607</a>.</p></div></div>
<div class="map-frame big"><iframe src="{e(MAP_RC)}" title="Map of the Race Course Road Centre" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div>'''
    course_page('advanced-itt.html', 'ait', 'Advanced Information Technology Training', [('Students', None), ('Advanced ITT', None)], 'The course on Advanced Information Technology (AICITSS) for CA students.',
                'AICITSS', main, ctas_=[('Registration', 'ait-registration.html'), ('Certificate', 'ait-certificate.html')])

    T = D['pAitReg']
    main = f'''<div class="prose wide">{md(T["text"])}</div>
{note(inline(T["notice"]), "warn")}
{facts(T["facts"], fee["ait"])}
{ctas(("Register on the Cloud Campus portal", REG), ("About the course", "advanced-itt.html"))}
<h2 class="h-sec">Find us</h2><div class="map-frame big"><iframe src="{e(MAP_VN)}" title="Map of ICAI Bhawan" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div>'''
    course_page('ait-registration.html', 'ait', 'Advanced ITT registration', [('Students', None), ('Advanced ITT', 'advanced-itt.html'), ('Registration', None)], 'Register for AICITSS (Advanced ITT) through the Cloud Campus portal.',
                'Registration is open', main, ctas_=[('Register on the portal', REG)])

    T = D['pAitRetest']
    main = f'''<div class="prose wide">{md(T["text"])}</div>
{note(inline(T["notice"]), "warn")}
{facts(T["facts"])}
{ctas(("Go to the exam portal", "https://advit.icaiexam.icai.org/"), ("About the course", "advanced-itt.html"))}'''
    course_page('ait-retest.html', 'ait', 'Advanced ITT exam re-test', [('Students', None), ('Advanced ITT', 'advanced-itt.html'), ('Re-test', None)], 'The AICITSS test is conducted by the ICAI Examination Department.',
                'AICITSS exam', main, ctas_=[('Go to the exam portal', 'https://advit.icaiexam.icai.org/')])
    cert('ait-certificate.html', 'ait', 'Advanced ITT', ('Advanced ITT', 'advanced-itt.html'), ('About the course', 'advanced-itt.html'))


def oc_gmcs():
    T, fee = D['pOrientation'], D['fees']
    pdf = [('Course details (PDF)', url(T['pdf']))] if T.get('pdf') else []
    main = f'''{facts(T["facts"], fee["orientation"])}
<div class="prose wide" id="details">{md(T["text"])}</div>
<div class="card venue">{ic("pin")}<div><h3>Register</h3><p>Registration is through the Cloud Campus portal only. ICAI Bhawan, 16/O Millers Tank Bed Area, Vasanth Nagar, Bengaluru 560052.</p></div></div>
{ctas(("Register on the Cloud Campus portal", REG), *pdf)}'''
    course_page('orientation.html', 'courses', 'ICITSS Orientation Course', [('Students', None), ('Orientation Course', None)], 'A 15 day full time course to groom you as a CA professional.',
                'ICITSS, IPCC orientation', main, ctas_=[('Register on the portal', REG), ('Course details', '#details')])

    T = D['pGmcs']
    main = f'''{facts(T["facts"], fee["gmcs"])}
<div class="prose wide" id="learn">{md(T["text"])}</div>
<h2 class="h-sec">Application forms</h2>{files(T["forms"])}
{ctas(("Register on the Cloud Campus portal", REG))}'''
    course_page('mcs.html', 'courses', 'Management and Communication Skills (MCS)', [('Students', None), ('MCS course', None)], 'A 15 day full time course for CA students in the last 12 months of practical training. It is part of Advanced ICITSS and was earlier called GMCS.',
                'Advanced ICITSS, formerly GMCS', main, ctas_=[('Register on the portal', REG), ('What you will learn', '#learn')])


# ---------- Library ----------
def year_groups(items):
    """Split a newest-first list into years. An item with no date goes with its neighbours, as '2018 to 2020' when they differ."""
    def year_of(it):
        if it.get('date'):
            return it['date'][:4]
        m = re.search(r'/(?:images/icons|downloads)/(20\d\d)/', str(it.get('link', '')))   # old files sit in a folder per year
        return m[1] if m else ''
    yrs = [year_of(it) for it in items]
    groups = []
    for i, it in enumerate(items):
        y = yrs[i]
        if not y:
            before = next((yrs[j] for j in range(i - 1, -1, -1) if yrs[j]), '')
            after = next((yrs[j] for j in range(i + 1, len(yrs)) if yrs[j]), '')
            y = before if before == after or not after else after if not before else f'{after} to {before}'
            y = y or 'Other materials'
        if not groups or groups[-1][0] != y:
            groups.append((y, []))
        groups[-1][1].append(it)
    return groups


def doc_card(it):
    link = url(it['link'])
    ext = link.rsplit('.', 1)[-1].upper() if '.' in link.rsplit('/', 1)[-1] else ''
    ext = ext if ext in ('PDF', 'PPTX', 'PPT', 'DOCX', 'XLSX') else ''
    what = {'PDF': 'PDF', 'PPTX': 'PowerPoint', 'PPT': 'PowerPoint'}.get(ext, 'Link')
    when = nice_date(it['date'], True) if it.get('date') else 'Background material'
    badge = f'<span class="doc-ic doc-x{" pp" if ext.startswith("PP") else ""}" aria-hidden="true">{ext}</span>' if ext else f'<span class="doc-ic">{ic("file")}</span>'
    info = file_info(it['link'])
    doc_ld(it['title'], it['link'])
    find = f' data-text="{search_text(it["title"], when, info.get("summary"), info.get("keywords"))}"' if info else ''
    return f'<a class="doc" href="{e(link)}"{" download" if ext in ("PPTX", "PPT", "DOCX", "XLSX") else ""}{find}>{badge}<span><b>{e(it["title"])}</b><small>{when}<span class="sr-only">, {what}</span></small>{doc_summary(it["link"])}</span></a>'


def lib_page(fname, kind, items, title, intro, kick, label):
    if kind == 'background':
        groups = year_groups(items)
        ids = {}
        def gid(y):
            ids[y] = ids.get(y, 0) + 1
            base = 'y' + re.sub(r'\W+', '-', y.lower())
            return base if ids[y] == 1 else f'{base}-{ids[y]}'
        blocks, jump = [], []
        for y, its in groups:
            i = gid(y)
            jump.append(f'<a href="#{i}">{e(y)}</a>')
            blocks.append(f'<div class="yr-grp" id="{i}"><h2 class="h-sec yr-h">{e(y)}</h2><div class="docs">{"".join(doc_card(it) for it in its)}</div></div>')
        main = f'''<div class="tool-row"><label class="search">{ic("search")}<span class="sr-only">Search</span><input type="search" placeholder="Search by topic or speaker" data-search="#lib .doc"></label><span class="muted count" data-count-of="#lib .doc">{len(items)} materials</span></div>
<nav class="yr-jump" aria-label="Go to a year">{"".join(jump)}</nav>
<div id="lib">{"".join(blocks)}</div><p class="empty-msg" hidden>Nothing matches your search.</p>
{note('PDFs open in your browser. PowerPoint files download to your device. Looking for something older? <a href="branch-contacts.html">Ask the Branch office</a>.')}'''
        body = hero(title, [('Resources', None), (title, None)], intro, kick=kick, tone='violet') + layout(main, 'library', fname)
        page(fname, f'{title} | {BRANCH}', intro, 'resources', body)
        return
    cards = []
    for it in items:
        name, link = it['title'], url(it['link'])
        cover = figimg(it['cover'], file_alt(it['cover']) or f'{label} {name}') if it.get('cover') else f'<span class="cover-ph"><b>{e(name)}</b><small>{e(label)}</small></span>'
        info = file_info(it['link'])
        doc_ld(f'{name} {label}', it['link'])
        sm = doc_summary(it['link'], 'book-sum')
        find = f' data-text="{search_text(label, name, info.get("summary"), info.get("keywords"))}"' if info else ''
        read = reader_link(it['link'], f'{name} {label}') if kind in ('branch', 'sicasa', 'annual', 'activity') else ''
        if read:
            # The cover and Read open the book view. Download keeps the PDF itself.
            cards.append(f'<div class="book has-read"{find}><a class="book-cv" href="{e(read)}" tabindex="-1" aria-hidden="true">{cover}</a><span class="book-tx"><small>{e(label)}</small><b>{e(name)}</b>{sm}'
                         f'<span class="book-btns"><a class="btn btn-primary btn-sm" href="{e(read)}">{ic("book")}Read<span class="sr-only"> {e(label)} {e(name)} as a book</span></a>'
                         f'<a class="btn btn-ghost btn-sm" href="{e(link)}" download>{ic("download")}Download<span class="sr-only"> {e(label)} {e(name)}, PDF</span></a></span></span></div>')
            continue
        kind_lbl = 'Download PDF' if link.lower().endswith('.pdf') else 'Download PowerPoint' if link.lower().endswith('.pptx') else 'Open'
        cards.append(f'<a class="book" href="{e(link)}"{" download" if link.lower().endswith(".pptx") else ""}{find}><span class="book-cv">{cover}</span><span class="book-tx"><small>{e(label)}</small><b>{e(name)}</b>{sm}<span class="dl">{kind_lbl} {ic("right")}</span></span></a>')
    grid = f'<div class="books">{"".join(cards)}</div>'
    main = f'''<div class="tool-row"><label class="search">{ic("search")}<span class="sr-only">Search</span><input type="search" placeholder="Search by keyword" data-search="#lib .book, #lib .doc"></label><span class="muted count" data-count-of="#lib .book, #lib .doc">{len(items)} items</span></div>
<div id="lib">{grid}</div><p class="empty-msg" hidden>Nothing matches your search.</p>
{note('Looking for an older issue? <a href="branch-contacts.html">Ask the branch office</a>.')}'''
    crumbs = [('Students', None), ('SICASA', 'sicasa.html'), (title, None)] if kind == 'sicasa' else [('Resources', None), (title, None)]
    body = hero(title, crumbs, intro, kick=kick, tone='violet') + layout(main, 'library' if kind != 'sicasa' else 'sicasa', fname)
    page(fname, f'{title} | {BRANCH}', intro, 'resources' if kind != 'sicasa' else 'students', body)


def reader():
    """The newsletter book view. Which PDF to show comes in the address (?f=...&t=...), so one page serves every issue."""
    tools = ''.join(f'<button class="rd-btn" type="button" data-rd="{k}"{" hidden" if k == "full" else ""}{" aria-pressed=\"false\"" if k == "full" else ""} aria-label="{lbl}" title="{lbl}">{ic(icon)}<span>{txt}</span></button>'
                    for k, icon, lbl, txt in [('first', 'chevrons-left', 'First page', 'First'), ('prev', 'left', 'Previous page', 'Previous'), ('next', 'right', 'Next page', 'Next'), ('last', 'chevrons-right', 'Last page', 'Last'),
                                              ('zoom', 'search', 'Zoom in to read small print', 'Zoom'), ('full', 'expand', 'Full screen', 'Full screen')])
    body = f'''<section class="reader" aria-labelledby="rd-h">
<div class="wrap">
  <div class="rd-head"><div><nav class="crumbs rd-crumbs" aria-label="Breadcrumb"><a href="index.html">Home</a><span aria-hidden="true">/</span><a href="newsletters.html">Branch Newsletters</a></nav>
  <h1 id="rd-h" class="rd-title">Newsletter</h1></div>
  <div class="rd-acts"><a class="btn btn-ghost btn-sm" href="newsletters.html">{ic("left")}All Newsletters</a><a class="btn btn-primary btn-sm" data-rd="download" href="#" download hidden>Download PDF</a></div></div>
  <div class="rd-bar" role="toolbar" aria-label="Turn pages">{tools}<span class="rd-count" aria-live="polite"></span></div>
  <div class="rd-stage loading"><p class="rd-msg" role="status">Opening the newsletter</p><div class="rd-book"></div></div>
  <p class="rd-help muted small">Turn pages with the buttons, the arrow keys, or by dragging a page corner. On a phone, swipe.</p>
</div>
<dialog class="rd-zoom" aria-label="Enlarged page"><button class="rd-zoom-x btn btn-primary btn-sm" type="button">Close</button><div class="rd-zoom-in"></div></dialog>
</section>
<noscript><div class="wrap"><p>The book view needs JavaScript. Please <a href="newsletters.html">download the newsletter</a> instead.</p></div></noscript>'''
    page('newsletter-reader.html', f'Newsletter | {BRANCH}', 'Read the branch newsletter as a book.', 'resources', body,
         scripts=f'<script src="{asset("vendor/page-flip-2.0.7/page-flip.browser.js")}" defer></script>\n<script type="module" src="{asset("reader.js")}"></script>\n')


def library():
    lib_page('newsletters.html', 'branch', D['newsletters'], 'Branch newsletters', 'Read and download the monthly newsletters of the branch.', 'Periodicals', 'Newsletter')
    lib_page('sicasa-newsletters.html', 'sicasa', D['sicasaNewsletters'], 'SICASA newsletters', 'Read and download the SICASA newsletters of the Bengaluru Branch.', 'Periodicals', 'SICASA newsletter')
    lib_page('background-materials.html', 'background', D['background'], 'Background materials', 'Notes and presentations from Branch seminars, study circles and programmes, from 2011 onwards.', 'Reference materials', 'Background material')
    lib_page('annual-reports.html', 'annual', D['annual'], 'Annual reports', 'Annual reports and financial statements of the branch.', 'Reports', 'Annual report')
    lib_page('activity-reports.html', 'activity', D['activity'], 'Activity reports', 'Yearly activity reports of the branch.', 'Reports', 'Activity report')


def tube():
    cards = ''.join(f'<a class="album" href="{e(url(a["link"]))}"><span class="album-cv">{figimg(a["image"], file_alt(a["image"]) or a["title"]) if a.get("image") else ""}<span class="play">{ic("yt")}</span></span><span class="album-tx"><b>{e(a["title"])}</b><small>{f'{int(a["count"]):,} videos' if a.get("count") else "Videos"}</small></span></a>' for a in D['albums'])
    main = f'''<div class="sec-head flat"><div><h2>Video albums</h2><p>Workshops, seminars and study circle meetings, recorded by the branch.</p></div></div>
<div class="albums" id="albums">{cards}</div>{ctas(("Open the YouTube channel", "https://www.youtube.com/channel/UC3P24xZySPcyEz3YJmw3qQQ"), ("Live TV", "live-tv.html"))}'''
    body = hero('ICAI Tube', [('Resources', None), ('ICAI Tube', None)], 'Watch the workshops, seminars and study circle meetings of the branch, organised in albums.',
                kick='Video library', ctas=[('Browse albums', '#albums'), ('YouTube channel', 'https://www.youtube.com/channel/UC3P24xZySPcyEz3YJmw3qQQ')], tone='rose') + layout(main, 'library', 'icai-tube.html')
    page('icai-tube.html', f'ICAI Tube | {BRANCH}', 'Video albums of seminars and study circle meetings of ICAI Bengaluru Branch (SIRC).', 'resources', body)


def mailform(fid, to, subject, fields, button):
    inp = []
    for name, label, typ in fields:
        ctl = f'<textarea id="{fid}-{name}" name="{name}" rows="5" required></textarea>' if typ == 'textarea' else f'<input id="{fid}-{name}" name="{name}" type="{typ}" required autocomplete="{ {"email": "email", "tel": "tel", "text": "name" if name == "name" else "off"}[typ] }">'
        inp.append(f'<div class="fld{" full" if typ == "textarea" else ""}"><label for="{fid}-{name}">{label}</label>{ctl}</div>')
    return f'''<form class="mform" data-mailto="{to}" data-subject="{e(subject)}" novalidate>{"".join(inp)}
<div class="full form-foot"><button class="btn btn-primary" type="submit">{button}</button><p class="form-msg" role="status"></p></div></form>'''


def live_tv():
    T = D['liveTv']
    on = bool(T.get('link'))
    card = f'<div class="live-card on"><span class="live-dot" aria-hidden="true"></span><div><b>Live now: {e(T["title"] or "branch programme")}</b><p>The session opens on the streaming page.</p></div><a class="btn btn-grad btn-sm" href="{e(url(T["link"]))}">Watch live</a></div>' if on else \
        '<div class="live-card"><span class="live-dot" aria-hidden="true"></span><div><b>No live event right now</b><p>Live sessions of branch programmes appear here when they start.</p></div><a class="btn btn-ghost btn-sm" href="icai-tube.html">Watch past videos</a></div>'
    main = f'''{card}
<h2 class="h-sec">Post your questions</h2><p class="muted">Ask the speaker a question about the live session. All fields are required. Sending opens your email app with the question filled in.</p>
{mailform("lt", "bangalore@icai.org", "Question for Live TV", [("name", "Name", "text"), ("mobile", "Mobile", "tel"), ("email", "Email", "email"), ("question", "Question", "textarea")], "Send question")}
<p class="muted small">You can also send queries to <a href="mailto:bangalore@icai.org">bangalore@icai.org</a>.</p>
<div class="card"><h3>Disclaimer</h3><p class="muted small">The views &amp; opinions expressed in the media or articles on this website are those of Speakers / Authors / Candidate &amp; do not necessarily reflect or represent the views &amp; opinions held by ICAI Bengaluru Branch (SIRC). We do not entertain any of the comments from viewers. Of course, suggestions if any can be shared to us separately.</p></div>'''
    body = hero('Live TV', [('Resources', None), ('Live TV', None)], 'Watch branch programmes live and send your questions to the speakers.', kick='Live now' if on else 'Offline right now', tone='rose') + layout(main, 'library', 'live-tv.html')
    page('live-tv.html', f'Live TV | {BRANCH}', 'Live broadcasts of programmes of ICAI Bengaluru Branch (SIRC).', 'resources', body)


# ---------- Contact ----------
# Topics for the query form. Keep in step with TOPICS in admin/src/queries.js.
QUERY_TOPICS = ['Events and CPE', 'Students and courses', 'Membership', 'Payments and refunds', 'This website', 'Something else']


def query_form():
    """The contact page query form. It sends to the form service (admin/src/forms.js), which emails the branch."""
    opts = '<option value="">Choose one</option>' + ''.join(f'<option>{e(t)}</option>' for t in QUERY_TOPICS)
    return f'''<form class="mform qform" novalidate>
<div class="fld"><label for="q-name">Your name</label><input id="q-name" name="name" type="text" required maxlength="80" autocomplete="name"></div>
<div class="fld"><label for="q-email">Email</label><input id="q-email" name="email" type="email" required maxlength="120" autocomplete="email"></div>
<div class="fld"><label for="q-mobile">Mobile <span class="opt">(optional)</span></label><input id="q-mobile" name="mobile" type="tel" maxlength="16" autocomplete="tel" inputmode="tel"></div>
<div class="fld"><label for="q-topic">About</label><select id="q-topic" name="topic" required>{opts}</select></div>
<div class="fld full"><label for="q-message">Your query</label><textarea id="q-message" name="message" rows="5" required maxlength="2000"></textarea></div>
<div class="hp" aria-hidden="true"><label for="q-website">Leave this empty</label><input id="q-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
<p class="full muted small">The branch uses your details only to reply to this query, and deletes them after 12 months. See the <a href="privacy-policy.html">privacy policy</a>.</p>
<div class="full form-foot"><button class="btn btn-primary" type="submit">Send query</button><p class="form-msg" role="status" aria-live="polite"></p></div></form>'''


def contact():
    tabs = [('vn', 'Vasanth Nagar (Branch)', MAP_VN), ('bg', 'Basavanagudi (South Centre)', MAP_BG), ('rc', 'Race Course Road Centre', MAP_RC)]
    tb = ''.join(f'<button role="tab" id="mt-{k}" aria-controls="mp-{k}" aria-selected="{str(i == 0).lower()}" tabindex="{0 if i == 0 else -1}">{e(n)}</button>' for i, (k, n, _) in enumerate(tabs))
    pn = ''.join(f'<div role="tabpanel" id="mp-{k}" aria-labelledby="mt-{k}" class="map-frame big"{"" if i == 0 else " hidden"}><iframe {"src" if i == 0 else "data-src"}="{e(u)}" title="Map of {e(n)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div>' for i, (k, n, u) in enumerate(tabs))
    body = hero('Contact the branch', [('Contact', None)], 'Write to us, call us, or visit ICAI Bhawan at Vasanth Nagar.', kick=BRANCH,
                ctas=[('Call 080 4394 4868', 'tel:+918043944868'), ('Send a query', '#msg')], tone='indigo') + f'''
<section aria-labelledby="c-h"><div class="wrap contact-grid">
  <div class="card">
    <h2 id="c-h" class="h3">Contact details</h2>
    <ul class="cinfo">
      <li>{ic("pin")}<span><b>ICAI Bhawan</b> 16/O Millers Tank Bed Area, Vasanth Nagar, behind Mahaveer Jain Hospital, Bengaluru 560052</span></li>
      <li>{ic("phone")}<span><b>Phone</b><a href="tel:+918043944868">080 4394 4868</a> / 876</span></li>
      <li>{ic("mail")}<span><b>Email</b><a href="mailto:bangalore@icai.org">bangalore@icai.org</a></span></li>
      <li>{ic("users")}<span><b>Departments</b><a href="branch-contacts.html">Phone numbers and emails, department by department</a></span></li>
    </ul>
  </div>
  <div class="card" id="msg">
    <h2 class="h3">Send a query</h2>
    <p class="muted small">It goes straight to the branch office, and they reply by email.</p>
    {query_form()}
  </div>
</div></section>
<section class="events-sec" aria-labelledby="map-h"><div class="wrap">
  <div class="sec-head"><div><span class="rule" aria-hidden="true"></span><h2 id="map-h">Find us</h2></div><div class="seg map-tabs" role="tablist" aria-label="Centres" data-tabs>{tb}</div></div>
  {pn}
</div></section>
<section aria-labelledby="ce-h"><div class="wrap">
  <div class="sec-head"><div><span class="rule" aria-hidden="true"></span><h2 id="ce-h">Our centres</h2></div></div>
  {centres_html()}
</div></section>'''
    page('contact.html', f'Contact | {BRANCH}', 'Address, phone, email, map and centres of ICAI Bengaluru Branch (SIRC).', 'contact', body)


def branch_contacts():
    T = D['pContacts']
    none = '<span class="muted">-</span>'
    parts = lambda t: [x.strip() for x in t.split(',') if x.strip()]
    rows, grp = [], None
    for r in T['departments']:
        if r['group'] != grp:
            grp = r['group']
            rows.append(f'<tr class="grp"><th colspan="3" scope="colgroup">{e(grp)}</th></tr>')
        dep = e(r['name']) + (f'<br><small>{e(r["detail"])}</small>' if r.get('detail') else '')
        num_h = '<br>'.join(f'<a href="tel:{digits(n)}">{e(n)}</a>' for n in parts(r['phones'])) or none
        mail_h = '<br>'.join(f'<a href="mailto:{e(m)}">{e(m)}</a>' for m in parts(r['emails'])) or none
        rows.append(f'<tr><td class="dep">{dep}</td><td data-label="Phone">{num_h}</td><td data-label="Email">{mail_h}</td></tr>')
    main = f'''<div class="tool-row"><label class="search">{ic("search")}<span class="sr-only">Search departments</span><input type="search" placeholder="Search departments, numbers or emails" data-search="#dir-t tbody tr:not(.grp)"></label></div>
<div class="tbl dir"><table id="dir-t"><caption class="sr-only">Department contacts</caption><thead><tr><th scope="col">Department</th><th scope="col">Phone</th><th scope="col">Email</th></tr></thead><tbody>{"".join(rows)}</tbody></table></div>
<p class="empty-msg" hidden>No department matches your search.</p><p class="muted small">{inline(T["note"])}</p>
<h2 class="h-sec">Application forms</h2>{files(T["forms"])}'''
    body = hero('Branch contacts', [('Contact', 'contact.html'), ('Branch contacts', None)], 'Phone numbers and email addresses, department by department.', kick=BRANCH, tone='indigo') + layout(main, 'contact', 'branch-contacts.html') + f'''
<section class="events-sec" aria-labelledby="ce-h"><div class="wrap"><div class="sec-head"><div><span class="rule" aria-hidden="true"></span><h2 id="ce-h">Our centres</h2></div></div>{centres_html(maps=True)}</div></section>'''
    page('branch-contacts.html', f'Branch contacts | {BRANCH}', 'Department phone numbers and emails of ICAI Bengaluru Branch (SIRC).', 'contact', body)


def build_inner():
    about(); committee(); roll(); chairperson(); media(); gallery()
    events_page('members'); events_page('students'); mdp(); fnfe(); member_courses(); policies(); subscription()
    sicasa(); sicasa_message(); itt_pages(); oc_gmcs()
    library(); reader(); tube(); live_tv()
    contact(); branch_contacts()
