"""Upcoming events written straight into the pages, so search engines and slow phones see them without scripts.
site.js draws the same rows again with the live list. Keep the two in step. Run inside build_website.py."""
from urllib.parse import quote

NO_EVENTS = {False: 'No member events are open right now. New events are added here as soon as they open.',
             True: 'No student events are open right now. SICASA events are added here as soon as they open.'}


def t12(t):
    if not t:
        return ''
    h, m = (int(x) for x in t.split(':')[:2])
    return f'{h % 12 or 12}{f":{m:02d}" if m else ""} {"pm" if h >= 12 else "am"}'


def load_events():
    out = []
    raw = json.loads(Path(os.environ.get('SITE_EVENTS') or ROOT / 'data' / 'events.json').read_text(encoding='utf-8'))
    keep = ['id', 'title', 'startDate', 'endDate', 'startTime', 'endTime', 'venue', 'categories', 'cpeHours', 'status', 'closesAt']
    for ev in raw if isinstance(raw, list) else []:
        try:
            x = {k: no_dash(v) if isinstance(v, str) else v for k in keep if (v := ev.get(k)) not in (None, '')}
            last = x.get('endDate') or x['startDate']
            if last < TODAY:
                continue
            x['_day'] = datetime.date.fromisoformat(x['startDate'])
            x['_time'] = t12(x.get('startTime')) + (f' to {t12(x["endTime"])}' if x.get('endTime') else '')
            on = [k for k, v in (x.get('categories') or {}).items() if v and v.get('enabled')]
            x['_student'] = bool(on) and all(k == 'student' for k in on)
            x['_link'] = f'{PORTAL}{"" if PORTAL_ROUTER != "hash" else "#/"}event/{quote(str(x["id"]), safe="")}'
            x['title']
        except (KeyError, ValueError, TypeError, AttributeError):
            continue  # one odd event never stops the website from building
        out.append(x)
    return sorted(out, key=lambda x: (x['startDate'], str(x.get('startTime') or '')))


EVENTS = load_events()


def event_row(x):
    closed = x.get('status') == 'closed'
    title, link, d = e(str(x['title'])), e(x['_link']), x['_day']
    chips = ('<span class="chip stu">Students</span>' if x['_student'] else '<span class="chip">Members</span>') + (f'<span class="chip cpe">{e(str(x["cpeHours"]))} CPE hours</span>' if x.get('cpeHours') else '') + ('<span class="chip closed">Registration closed</span>' if closed else '')
    act = f'<a class="btn btn-ghost btn-sm" href="{link}">Details</a>' if closed else f'<a class="btn btn-primary btn-sm" href="{link}" aria-label="Register for {title}">Register</a>'
    return f'''<li class="ev{" student" if x["_student"] else ""}{" is-closed" if closed else ""}"><div class="ev-date" aria-hidden="true"><b>{d.day}</b><span>{MONTHS[d.month - 1][:3]}, {"Mon Tue Wed Thu Fri Sat Sun".split()[d.weekday()]}</span></div>
<div><div class="chips">{chips}</div><h3><a href="{link}">{title}</a></h3><div class="meta"><span>{ic("clock")}{e(x["_time"])}</span>{f'<span>{ic("pin")}{e(str(x["venue"]))}</span>' if x.get("venue") else ""}</div></div>
<div class="ev-act">{act}</div></li>'''


def event_list(student, n=6):
    return ''.join(event_row(x) for x in [x for x in EVENTS if x['_student'] == student][:n]) or f'<li class="ev-empty">{NO_EVENTS[student]}</li>'


def event_months(student):
    groups = {}
    for x in EVENTS:
        if x['_student'] == student:
            groups.setdefault(f'{MONTHS[x["_day"].month - 1]} {x["_day"].year}', []).append(x)
    return ''.join(f'<div class="ev-month"><h3>{m}<span>{len(v)} event{"s" if len(v) > 1 else ""}</span></h3><ul class="ev-list">{"".join(map(event_row, v))}</ul></div>' for m, v in groups.items()) or f'<p class="ev-empty">{NO_EVENTS[student]}</p>'


def event_week():
    xs = [x for x in EVENTS if x.get('status') != 'closed'][:3]
    return ''.join(f'<li><div class="wk-date"><b>{x["_day"].day}</b><span>{MONTHS[x["_day"].month - 1][:3]}</span></div><div><a href="{e(x["_link"])}">{e(str(x["title"]))}</a><small>{e(x["_time"])}{", for students" if x["_student"] else ""}</small></div></li>' for x in xs) or '<li class="empty">New events are added here as soon as registration opens.</li>'
