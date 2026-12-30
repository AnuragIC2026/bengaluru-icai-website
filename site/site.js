// ICAI Bengaluru Branch (SIRC), main website behaviour: menu, slider, tabs and the live events list.
{
  const $ = (s, r = document) => r.querySelector(s)
  const $$ = (s, r = document) => [...r.querySelectorAll(s)]
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // ---- header menu ----
  const head = $('.head')
  const burger = $('.burger')
  const setHeadH = () => head && document.documentElement.style.setProperty('--head-h', head.getBoundingClientRect().bottom + 'px')
  if (burger) {
    burger.addEventListener('click', () => {
      setHeadH()
      const open = head.classList.toggle('menu-open')
      burger.setAttribute('aria-expanded', String(open))
      burger.innerHTML = open
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>'
      burger.setAttribute('aria-label', open ? 'Close menu' : 'Menu')
      document.body.style.overflow = open ? 'hidden' : ''
      // Keyboard: opening moves focus into the drawer, closing brings it back to this button
      if (open) { const first = $('.nav .nav-top', head); if (first) first.focus() } else burger.focus()
    })
    // While the drawer is open, Tab cycles through the drawer and the close button only
    head.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab' || !head.classList.contains('menu-open')) return
      const items = [...$$('.nav a, .nav button', head)].filter((x) => x.offsetParent !== null)
      items.push(burger)
      const i = items.indexOf(document.activeElement)
      const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i === items.length - 1 || i < 0 ? 0 : i + 1)
      e.preventDefault()
      items[next].focus()
    })
    // A tap on the dimmed page behind the drawer closes it (the dim layer belongs to .head itself)
    head.addEventListener('click', (e) => { if (e.target === head && head.classList.contains('menu-open')) burger.click() })
    // Turning a tablet or widening the window past the phone menu closes it, so the page can scroll again
    const wide = window.matchMedia('(min-width: 1101px)')
    const onWide = () => { if (wide.matches && head.classList.contains('menu-open')) burger.click() }
    if (wide.addEventListener) wide.addEventListener('change', onWide)
  }
  $$('.nav li.has-drop > .nav-top').forEach((btn) => {
    btn.addEventListener('click', () => {
      const li = btn.parentElement
      const open = !li.classList.contains('open')
      $$('.nav li.open').forEach((x) => { x.classList.remove('open'); x.firstElementChild.setAttribute('aria-expanded', 'false') })
      li.classList.toggle('open', open)
      btn.setAttribute('aria-expanded', String(open))
    })
  })
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.nav li')) $$('.nav li.open').forEach((x) => { x.classList.remove('open'); x.firstElementChild.setAttribute('aria-expanded', 'false') })
  })
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return
    $$('.nav li.open').forEach((x) => { x.classList.remove('open'); x.firstElementChild.setAttribute('aria-expanded', 'false') })
    if (head && head.classList.contains('menu-open')) burger.click()
  })

  // ---- generic tabs (help section, events) ----
  function tabs(list, onChange) {
    const btns = $$('[role="tab"]', list)
    const select = (b, focus) => {
      btns.forEach((x) => {
        const on = x === b
        x.setAttribute('aria-selected', String(on))
        x.tabIndex = on ? 0 : -1
        const p = document.getElementById(x.getAttribute('aria-controls'))
        if (p) p.hidden = !on
      })
      if (focus) b.focus()
      onChange && onChange(b)
    }
    btns.forEach((b, i) => {
      b.addEventListener('click', () => select(b))
      b.addEventListener('keydown', (e) => {
        const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
        if (!d) return
        e.preventDefault()
        select(btns[(i + d + btns.length) % btns.length], true)
      })
    })
    return select
  }
  $$('[data-tabs]').forEach((t) => tabs(t))

  // ---- slider ----
  const slider = $('.slider')
  if (slider) {
    const slides = $$('.slide', slider)
    const tabBtns = $$('.s-tabs button', slider)
    const pauseBtn = $('.s-ctrl .pause', slider)
    let i = 0, timer = null, paused = reduce, hover = false
    const show = (n) => {
      i = (n + slides.length) % slides.length
      slides.forEach((s, k) => {
        const on = k === i
        s.classList.toggle('on', on)
        s.inert = !on
        s.setAttribute('aria-hidden', String(!on))
      })
      tabBtns.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)))
    }
    const bar = $('.s-progress i', slider)
    const run = () => {
      clearInterval(timer)
      if (bar) { bar.classList.remove('run'); void bar.offsetWidth }
      if (!paused && !hover) {
        timer = setInterval(() => { show(i + 1); if (bar) { bar.classList.remove('run'); void bar.offsetWidth; bar.classList.add('run') } }, 7000)
        if (bar) bar.classList.add('run')
      }
    }
    const setPaused = (p) => {
      paused = p
      pauseBtn.setAttribute('aria-label', p ? 'Play slides' : 'Pause slides')
      pauseBtn.innerHTML = p ? '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>' : '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>'
      run()
    }
    tabBtns.forEach((b, k) => b.addEventListener('click', () => { show(k); run() }))
    $('.s-ctrl .prev', slider).addEventListener('click', () => { show(i - 1); run() })
    $('.s-ctrl .next', slider).addEventListener('click', () => { show(i + 1); run() })
    pauseBtn.addEventListener('click', () => setPaused(!paused))
    const slideBox = $('.slides', slider)
    slideBox.addEventListener('mouseenter', () => { hover = true; run() })
    slideBox.addEventListener('mouseleave', () => { hover = false; run() })
    slideBox.addEventListener('focusin', () => { hover = true; run() })
    slideBox.addEventListener('focusout', () => { hover = false; run() })
    show(0)
    setPaused(paused)
  }

  // ---- events: a fallback copy shows at once, then the live list from the event portal replaces it ----
  const PORTAL = String(window.SITE_PORTAL || '/').replace(/\/?$/, '/')
  const PORTAL_API = String(window.SITE_PORTAL_API || '').replace(/\/$/, '')
  const CLEAN = window.SITE_PORTAL_ROUTER !== 'hash'
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const ist = (d, t) => new Date(`${d}T${t || '00:00'}:00+05:30`)
  const t12 = (t) => {
    if (!t) return ''
    let [h, m] = t.split(':').map(Number)
    const ap = h >= 12 ? 'pm' : 'am'
    h = h % 12 || 12
    return m ? `${h}:${String(m).padStart(2, '0')} ${ap}` : `${h} ${ap}`
  }
  const timeRange = (e) => (e.endTime ? `${t12(e.startTime)} to ${t12(e.endTime)}` : t12(e.startTime))
  const dparts = (d) => { const x = ist(d, '12:00'); return { day: x.getUTCDate(), mon: MON[x.getUTCMonth()], dow: DOW[x.getUTCDay()] } }
  const cats = (e) => Object.entries(e.categories || {}).filter(([, v]) => v && v.enabled).map(([k]) => k)
  const isStudent = (e) => { const c = cats(e); return c.length > 0 && c.every((k) => k === 'student') }
  const link = (e) => `${PORTAL}${CLEAN ? '' : '#/'}event/${encodeURIComponent(e.id)}`
  const track = $('.tk-track')
  const notices = track ? track.innerHTML : ''

  const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  const heldOn = (e) => {
    const a = ist(e.startDate, '12:00'), b = ist(e.endDate || e.startDate, '12:00')
    const d = (x) => x.getUTCDate(), m = (x) => MON[x.getUTCMonth()], y = (x) => x.getUTCFullYear()
    if (+a === +b) return `Held on ${d(a)} ${m(a)} ${y(a)}`
    if (m(a) === m(b) && y(a) === y(b)) return `Held from ${d(a)} to ${d(b)} ${m(b)} ${y(b)}`
    return `Held from ${d(a)} ${m(a)} to ${d(b)} ${m(b)} ${y(b)}`
  }

  function renderEvents(EVENTS) {
  const now = new Date()
  const all = EVENTS.filter((e) => e && e.id && e.startDate).map((e) => {
    const start = ist(e.startDate, e.startTime)
    const end = ist(e.endDate || e.startDate, e.endTime || '23:59')
    const closesAt = e.closesAt ? new Date(`${e.closesAt}:00+05:30`) : start
    const closed = e.status === 'closed' || now >= closesAt
    const past = now >= end
    return { ...e, start, end, past, closed: closed || past, student: isStudent(e) }
  })
  const live = all.filter((e) => !e.past).sort((a, b) => a.start - b.start)
  // When a list has nothing coming up, the last few events that were held show instead, newest first.
  const pastFor = (student) => all.filter((e) => e.past && e.student === student).sort((a, b) => b.end - a.end).slice(0, 3)
  const row = (e) => {
    const p = dparts(e.startDate)
    const chips = [
      e.student ? '<span class="chip stu">Students</span>' : '<span class="chip">Members</span>',
      e.cpeHours ? `<span class="chip cpe">${esc(e.cpeHours)} CPE hours</span>` : '',
      e.past ? `<span class="chip closed">${heldOn(e)}</span>` : e.closed ? '<span class="chip closed">Registration closed</span>' : '',
    ].filter(Boolean).join(' ')
    return `<li class="ev${e.student ? ' student' : ''}${e.closed ? ' is-closed' : ''}">
      <div class="ev-date" aria-hidden="true"><b>${p.day}</b> <span>${p.mon}, ${p.dow}</span></div>
      <div><div class="chips">${chips}</div>
        <h3><a href="${link(e)}">${esc(e.title)}</a></h3>
        <div class="meta"><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>${esc(timeRange(e))}</span> ${e.venue ? `<span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>${esc(e.venue)}</span>` : ''}</div>
      </div>
      <div class="ev-act">${e.closed ? `<a class="btn btn-ghost btn-sm" href="${link(e)}">Details</a>` : `<a class="btn btn-primary btn-sm" href="${link(e)}" aria-label="Register for ${esc(e.title)}">Register</a>`}</div>
    </li>`
  }
  const fill = (id, list, empty, past) => {
    const el = document.getElementById(id)
    if (!el) return
    el.innerHTML = list.length ? list.slice(0, 6).map(row).join('') : `<li class="ev-empty">${empty}</li>${past.length ? `<li class="ev-sub">Recently held</li>${past.map(row).join('')}` : ''}`
  }
  const members = live.filter((e) => !e.student)
  const students = live.filter((e) => e.student)
  fill('ev-members', members, 'No member events are open right now. New events are added here as soon as they open.', pastFor(false))
  fill('ev-students', students, 'No student events are open right now. SICASA events are added here as soon as they open.', pastFor(true))
  // a 0 is left out: an empty badge reads better than "0"
  const setCount = (sel, n) => $$(sel).forEach((el) => { el.textContent = n ? String(n) : ''; el.hidden = !n })
  setCount('[data-count="members"]', members.filter((e) => !e.closed).length)
  setCount('[data-count="students"]', students.filter((e) => !e.closed).length)
  setCount('[data-count="open"]', live.filter((e) => !e.closed).length)

  // "Coming up" list on the welcome slide
  const week = document.getElementById('week-list')
  if (week) {
    const next = live.filter((e) => !e.closed).slice(0, 3)
    week.innerHTML = next.length
      ? next.map((e) => { const p = dparts(e.startDate); return `<li><div class="wk-date"><b>${p.day}</b> <span>${p.mon}</span></div> <div><a href="${link(e)}">${esc(e.title)}</a> <small>${esc(timeRange(e))}${e.student ? ', for students' : ''}</small></div></li>` }).join('')
      : '<li class="empty">New events are added here as soon as registration opens.</li>'
  }

  // ticker: next events first, then the latest notices
  if (track) {
    const evItems = live.filter((e) => !e.closed).slice(0, 5).map((e) => { const p = dparts(e.startDate); return `<a href="${link(e)}">${p.day} ${p.mon}: ${esc(e.title)}${e.student ? ', for students' : ''}</a>` })
    const base = evItems.join('') + notices
    track.innerHTML = base + base.replace(/<a /g, '<a tabindex="-1" aria-hidden="true" ')
  }

  // events pages: every open event, grouped by month
  $$('[data-events-page]').forEach((box) => {
    const want = box.dataset.eventsPage === 'students'
    const list = live.filter((e) => e.student === want)
    if (!list.length) {
      const past = pastFor(want)
      box.innerHTML = `<p class="ev-empty">${want ? 'No student events are open right now. SICASA events are added here as soon as they open.' : 'No member events are open right now. New events are added here as soon as they open.'}</p>` +
        (past.length ? `<div class="ev-month"><h3>Recently Held</h3><ul class="ev-list">${past.map(row).join('')}</ul></div>` : '')
      return
    }
    const groups = new Map()
    list.forEach((e) => {
      const d = ist(e.startDate, '12:00')
      const key = `${MONTH[d.getUTCMonth()]} ${d.getUTCFullYear()}`
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(e)
    })
    box.innerHTML = [...groups].map(([m, evs]) => `<div class="ev-month"><h3>${m}<span>${evs.length} event${evs.length > 1 ? 's' : ''}</span></h3><ul class="ev-list">${evs.map(row).join('')}</ul></div>`).join('')
  })
  }

  // "Last change on ...": the newest updatedAt in the portal's list, as an India date
  function showUpdated(list) {
    const t = Math.max(...list.map((e) => Date.parse(e && e.updatedAt)).filter((n) => !isNaN(n)))
    if (!isFinite(t)) return
    const d = new Date(t + 330 * 60000)
    const iso = d.toISOString().slice(0, 10)
    $$('[data-ev-updated]').forEach((el) => {
      el.innerHTML = `Live from the registration portal. Last change on <time datetime="${iso}">${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}</time>.`
      el.hidden = false
    })
  }
  renderEvents(Array.isArray(window.SITE_EVENTS) ? window.SITE_EVENTS : [])
  // Live list from the portal. Read only, no cookies sent. If the portal is down the fallback copy stays.
  if (PORTAL_API && window.fetch) {
    const ctl = 'AbortController' in window ? new AbortController() : null
    const timer = ctl && setTimeout(() => ctl.abort(), 6000)
    fetch(`${PORTAL_API}/api/events`, { credentials: 'omit', signal: ctl ? ctl.signal : undefined })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((list) => { if (Array.isArray(list)) { renderEvents(list); showUpdated(list) } })
      .catch(() => {})
      .finally(() => timer && clearTimeout(timer))
  }

  // ---- newsletter signup (switched on when the site goes live) ----
  const nl = $('.nl-form')
  if (nl) {
    nl.addEventListener('submit', (e) => {
      e.preventDefault()
      const v = nl.email.value.trim()
      const msg = $('.nl-msg')
      msg.textContent = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? 'Thanks. Sign ups will start when the new website goes live.' : 'Please enter a valid email address.'
    })
  }

  // ---- scroll reveal ----
  const revealSel = '.sec-head, .task, .ev, .card, .person, .centre, .stat, .notices li, .newsl, .courses, .facts li, .prose, .chair-card, .chair-av, .pcard, .scard, .book, .album, .kfacts li, .timeline li, .story-photos, .doc, .course-list li, .clip'
  const items = $$(revealSel).filter((el) => !el.closest('.slider') && !el.closest('[role="tabpanel"][hidden]'))
  if ('IntersectionObserver' in window && !reduce) {
    const groups = new Map()
    items.forEach((el) => {
      const key = el.parentElement
      const n = (groups.get(key) || 0)
      groups.set(key, n + 1)
      el.style.setProperty('--d', `${Math.min(n, 6) * 0.07}s`)
      el.classList.add('reveal')
    })
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return
        en.target.classList.add('in')
        io.unobserve(en.target)
      })
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 })
    items.forEach((el) => io.observe(el))
  }

  // ---- count up the branch numbers when they come into view ----
  const nums = $$('[data-to]')
  if (nums.length && 'IntersectionObserver' in window && !reduce) {
    const fmt = (n, el) => (el.dataset.prefix || '') + (el.hasAttribute('data-plain') ? String(n) : n.toLocaleString('en-IN')) + (el.dataset.suffix || '')
    const io2 = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return
        const el = en.target
        io2.unobserve(el)
        const to = Number(el.dataset.to)
        const from = el.hasAttribute('data-plain') ? Math.max(0, to - 60) : 0
        const t0 = performance.now(), dur = 1400
        const step = (t) => {
          const k = Math.min(1, (t - t0) / dur)
          const eased = 1 - Math.pow(1 - k, 3)
          el.textContent = fmt(Math.round(from + (to - from) * eased), el)
          if (k < 1) requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      })
    }, { threshold: 0.6 })
    nums.forEach((el) => io2.observe(el))
  }

  // ---- filter chips ----
  $$('[data-filter]').forEach((bar) => {
    const grid = $(bar.dataset.filter)
    if (!grid) return
    $$('button', bar).forEach((b) => b.addEventListener('click', () => {
      $$('button', bar).forEach((x) => x.setAttribute('aria-pressed', String(x === b)))
      const f = b.dataset.f
      ;[...grid.children].forEach((c) => { c.hidden = !!f && c.dataset.grp !== f })
    }))
  })

  // ---- search boxes ----
  $$('input[data-search]').forEach((inp) => {
    const sel = inp.dataset.search
    const scope = inp.closest('.main-col, section') || document
    const empty = $('.empty-msg', scope)
    const counter = $(`[data-count-of="${sel}"]`)
    const label = counter ? counter.textContent.replace(/^\d+\s*/, '') : ''
    inp.addEventListener('input', () => {
      const q = inp.value.trim().toLowerCase()
      let n = 0
      $$(sel).forEach((el) => {
        const hit = !q || (el.dataset.text || el.textContent).toLowerCase().includes(q)
        el.hidden = !hit
        if (hit) n++
      })
      if (empty) empty.hidden = n > 0
      if (counter) counter.textContent = `${n} ${label}`
      // Year groups: hide a year with nothing left in it, and the year links while searching
      $$('.yr-grp', scope).forEach((g) => { g.hidden = !!q && !$$(sel, g).some((el) => !el.hidden) })
      $$('.yr-jump', scope).forEach((j) => { j.hidden = !!q })
    })
  })

  // ---- sortable results table ----
  $$('[data-sort]').forEach((bar) => {
    const tb = $(`${bar.dataset.sort} tbody`)
    $$('button', bar).forEach((b) => b.addEventListener('click', () => {
      $$('button', bar).forEach((x) => x.setAttribute('aria-pressed', String(x === b)))
      const k = b.dataset.k
      const rows = $$('tr', tb)
      rows.sort((a, c) => (k === 'm' ? c.dataset.m - a.dataset.m : k === 'name' ? a.dataset.name.localeCompare(c.dataset.name) : a.dataset.n - c.dataset.n))
      rows.forEach((r) => tb.appendChild(r))
    }))
  })

  // ---- map tabs: load each map only when its tab is opened ----
  $$('.map-tabs [role="tab"]').forEach((b) => b.addEventListener('click', () => {
    const f = $(`#${b.getAttribute('aria-controls')} iframe[data-src]`)
    if (f) { f.src = f.dataset.src; f.removeAttribute('data-src') }
  }))

  // ---- lightbox for gallery and press clippings ----
  const lbItems = () => $$('a[data-lb]').filter((a) => !a.hidden)
  if ($('a[data-lb]')) {
    const dlg = document.createElement('dialog')
    dlg.className = 'lb'
    dlg.setAttribute('aria-label', 'Photo viewer')
    dlg.innerHTML = `<figure><img alt=""><figcaption></figcaption></figure>
      <button class="lb-x" type="button" aria-label="Close">&times;</button>
      <button class="lb-p" type="button" aria-label="Previous photo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m15 18-6-6 6-6"/></svg></button>
      <button class="lb-n" type="button" aria-label="Next photo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 18 6-6-6-6"/></svg></button>`
    document.body.appendChild(dlg)
    let cur = 0
    const show = (i) => {
      const items = lbItems()
      cur = (i + items.length) % items.length
      const a = items[cur]
      $('img', dlg).src = a.getAttribute('href')
      $('img', dlg).alt = a.dataset.cap || ''
      $('figcaption', dlg).textContent = `${a.dataset.cap || ''}  (${cur + 1} of ${items.length})`
    }
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[data-lb]')
      if (!a) return
      e.preventDefault()
      show(lbItems().indexOf(a))
      dlg.showModal()
    })
    $('.lb-x', dlg).addEventListener('click', () => dlg.close())
    $('.lb-p', dlg).addEventListener('click', () => show(cur - 1))
    $('.lb-n', dlg).addEventListener('click', () => show(cur + 1))
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close() })
    dlg.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') show(cur + 1); if (e.key === 'ArrowLeft') show(cur - 1) })
  }

  // ---- contact page query form: sends to the branch through the form service ----
  const qf = $('.qform')
  if (qf) {
    const API = String(window.SITE_QUERY_API || '')
    const msg = $('.form-msg', qf)
    const say = (t, kind) => { msg.textContent = t; msg.className = `form-msg${kind ? ` ${kind}` : ''}` }
    let token = '', asked = null
    // The server hands out a short lived token when someone starts typing. A script that posts at once is refused.
    const getToken = () => (asked ||= fetch(`${API}/start`, { credentials: 'omit' }).then((r) => r.json()).then((d) => { token = d.token }).catch(() => { asked = null }))
    if (API) qf.addEventListener('focusin', getToken, { once: true })
    qf.addEventListener('submit', async (ev) => {
      ev.preventDefault()
      const v = (n) => qf.elements[n].value.trim()
      const need = [['name', v('name').length >= 2], ['email', /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v('email'))], ['topic', !!v('topic')], ['message', v('message').length >= 10]]
      const bad = need.find(([, ok]) => !ok)
      if (bad) {
        const label = $(`label[for="q-${bad[0]}"]`, qf).childNodes[0].textContent.trim().toLowerCase()
        say(bad[0] === 'message' ? 'Please write a little more about your query.' : `Please fill in ${label} correctly.`, 'bad')
        qf.elements[bad[0]].focus()
        return
      }
      if (!API) { say('This is the test copy, so nothing is sent. On the live website the query goes to the Branch office.', 'good'); return }
      const btn = $('button[type="submit"]', qf)
      btn.disabled = true
      say('Sending')
      try {
        await getToken()
        const send = () => fetch(API, { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, website: v('website'), name: v('name'), email: v('email'), mobile: v('mobile'), topic: v('topic'), message: v('message') }) })
        let r = await send()
        let d = await r.json().catch(() => ({}))
        // Too quick, or an old token: get a fresh one, let it come of age (3 seconds), try once more
        if (d.retry) { asked = null; await getToken(); await new Promise((ok) => setTimeout(ok, 3300)); r = await send(); d = await r.json().catch(() => ({})) }
        if (!r.ok || !d.ok) throw new Error(d.error || '')
        const to = v('email')
        qf.reset()
        say(`Thank you. Your query has reached the Branch office, and they will reply to ${to}.`, 'good')
      } catch (e) {
        say(e.message || 'The query could not be sent. Please email bangalore@icai.org or call 080 4394 4868.', 'bad')
      } finally {
        btn.disabled = false
      }
    })
  }

  // ---- UPDATES e-subscription: members sign up for branch updates (form service, /api/subscribe) ----
  const sf = $('.subform')
  if (sf) {
    const API = String(window.SITE_FORMS_API || '')
    const msg = $('.form-msg', sf)
    const img = $('.cap-img', sf)
    const say = (t, kind) => { msg.textContent = t; msg.className = `form-msg${kind ? ` ${kind}` : ''}` }
    const v = (n) => sf.elements[n].value.trim()
    const errOf = (n) => $(`#s-${n}-e`, sf)
    const mark = (n, text) => {
      const el = sf.elements[n]
      errOf(n).textContent = text || ''
      if (text) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid')
    }
    // Common slips in email addresses, so we can ask "did you mean ...?"
    const TYPO = { 'gmial.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.in': 'gmail.com', 'gnail.com': 'gmail.com', 'yaho.com': 'yahoo.com', 'yahoo.co': 'yahoo.co.in', 'yahoo.con': 'yahoo.com', 'hotmial.com': 'hotmail.com', 'outlok.com': 'outlook.com', 'rediffmail.co': 'rediffmail.com', 'icai.or': 'icai.org' }
    const NAME = /^[\p{L}][\p{L}\p{M} .'-]*$/u
    const mobile = (t) => { const d = t.replace(/[\s()-]/g, '').replace(/^\+?91(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, ''); return /^[6-9]\d{9}$/.test(d) ? d : '' }
    const rules = {
      membershipNo: () => /^\d{6}$/.test(v('membershipNo')) ? '' : 'Enter your 6 digit membership number.',
      surname: () => !v('surname') ? 'Enter your surname.' : NAME.test(v('surname')) ? '' : 'Use letters only.',
      firstName: () => !v('firstName') ? 'Enter your first name.' : NAME.test(v('firstName')) ? '' : 'Use letters only.',
      middleName: () => !v('middleName') || NAME.test(v('middleName')) ? '' : 'Use letters only.',
      address: () => v('address').length >= 5 ? '' : 'Enter your professional address as per ICAI record.',
      city: () => v('city').length >= 2 ? '' : 'Enter your professional city.',
      mobile: () => mobile(v('mobile')) ? '' : 'Enter a 10 digit Indian mobile number, starting with 6, 7, 8 or 9.',
      email: () => {
        const t = v('email').toLowerCase()
        if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(t)) return 'Enter a valid email address, like name@gmail.com.'
        const dom = t.split('@')[1]
        return TYPO[dom] ? `Did you mean ${t.split('@')[0]}@${TYPO[dom]}? Please check the address.` : ''
      },
      consent: () => sf.elements.consent.checked ? '' : 'Please tick to agree before you submit.',
      captcha: () => /^[A-Za-z0-9]{5}$/.test(v('captcha').replace(/\s+/g, '')) ? '' : 'Type the 5 letters and numbers from the picture.',
    }
    // Check a field when the visitor leaves it, and again as they fix it
    Object.keys(rules).forEach((n) => {
      const el = sf.elements[n]
      el.addEventListener('blur', () => { if (el.type === 'checkbox' || el.value.trim()) mark(n, rules[n]()) })
      el.addEventListener(el.type === 'checkbox' ? 'change' : 'input', () => { if (errOf(n).textContent) mark(n, rules[n]()) })
    })
    sf.elements.membershipNo.addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6) })

    // The captcha picture. On the test copy there is no server, so a picture is drawn here and nothing is sent.
    let capToken = '', demoAnswer = ''
    const demoPicture = () => {
      const A = 'ACDEFHJKLMNPRTUVWXY34679'
      demoAnswer = Array.from({ length: 5 }, () => A[Math.floor(Math.random() * A.length)]).join('')
      const c = document.createElement('canvas'); c.width = 220; c.height = 70
      const g = c.getContext('2d')
      g.fillStyle = '#f4f2fb'; g.fillRect(0, 0, 220, 70)
      for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(60,40,120,${Math.random() * 0.25})`; g.fillRect(Math.random() * 220, Math.random() * 70, 2, 2) }
      g.font = 'bold 34px sans-serif'; g.textBaseline = 'middle'
      ;[...demoAnswer].forEach((ch, i) => { g.save(); g.translate(26 + i * 38, 36 + (Math.random() * 10 - 5)); g.rotate(Math.random() * 0.5 - 0.25); g.fillStyle = '#2a1f5c'; g.fillText(ch, -10, 0); g.restore() })
      g.strokeStyle = 'rgba(42,31,92,.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 20 + Math.random() * 30); g.bezierCurveTo(70, Math.random() * 70, 150, Math.random() * 70, 220, 20 + Math.random() * 30); g.stroke()
      return c.toDataURL('image/png')
    }
    let loading = null
    const newPicture = () => (loading ||= (async () => {
      sf.elements.captcha.value = ''
      try {
        if (!API) { img.src = demoPicture() } else {
          const r = await fetch(`${API}/captcha`, { credentials: 'omit', cache: 'no-store' })
          const d = await r.json()
          if (!r.ok || !d.image) throw new Error()
          capToken = d.token; img.src = d.image
        }
        img.hidden = false
      } catch { mark('captcha', 'The picture did not load. Choose New picture to try again.') } finally { loading = null }
    })())
    newPicture()
    $('.cap-new', sf).addEventListener('click', () => { mark('captcha', ''); newPicture().then(() => sf.elements.captcha.focus()) })

    sf.addEventListener('submit', async (ev) => {
      ev.preventDefault()
      say('')
      const bad = Object.keys(rules).map((n) => [n, rules[n]()]).filter(([n, t]) => { mark(n, t); return t })
      if (bad.length) {
        say(bad.length === 1 ? 'Please fix the field marked in red.' : `Please fix the ${bad.length} fields marked in red.`, 'bad')
        sf.elements[bad[0][0]].focus()
        return
      }
      if (!API) {
        if (v('captcha').toUpperCase().replace(/\s+/g, '') !== demoAnswer) { mark('captcha', 'The letters did not match the picture. Please type the new ones.'); newPicture(); sf.elements.captcha.focus(); return }
        say('This is the test copy, so nothing is saved. On the live website your details reach the Branch and you are signed up for updates.', 'good')
        newPicture()
        return
      }
      const btn = $('button[type="submit"]', sf)
      btn.disabled = true
      say('Sending')
      const body = () => JSON.stringify({ captchaToken: capToken, captcha: v('captcha'), website: v('website'), membershipNo: v('membershipNo'), surname: v('surname'), firstName: v('firstName'), middleName: v('middleName'), address: v('address'), city: v('city'), mobile: v('mobile'), email: v('email'), emailUpdates: sf.elements.emailUpdates.checked, consent: sf.elements.consent.checked })
      const send = async () => { const r = await fetch(`${API}/subscribe`, { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json' }, body: body() }); return [r, await r.json().catch(() => ({}))] }
      try {
        let [r, d] = await send()
        // Typed very fast: the server wants the picture to be at least 2 seconds old
        if (d.retry) { await new Promise((ok) => setTimeout(ok, 2200)); [r, d] = await send() }
        if (!r.ok || !d.ok) {
          if (d.newCaptcha) await newPicture()
          if (d.field && sf.elements[d.field]) { mark(d.field, d.error); sf.elements[d.field].focus() }
          throw new Error(d.error || '')
        }
        const name = v('firstName'), to = v('email')
        sf.reset()
        say(d.status === 'updated' ? `Thank you, ${name}. Your details are updated, and Branch updates will go to ${to}.` : `Thank you, ${name}. You are signed up, and Branch updates will go to ${to}.`, 'good')
        await newPicture()
        msg.focus?.()
      } catch (e) {
        say(e.message || 'It could not be sent. Please try again, or email bangalore@icai.org.', 'bad')
      } finally {
        btn.disabled = false
      }
    })
  }

  // ---- forms that open the visitor's email app ----
  $$('form[data-mailto]').forEach((f) => {
    f.addEventListener('submit', (ev) => {
      ev.preventDefault()
      const msg = $('.form-msg', f)
      const bad = $$('[required]', f).find((x) => !x.value.trim() || (x.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(x.value.trim())))
      if (bad) { msg.textContent = `Please fill in ${$(`label[for="${bad.id}"]`, f).textContent.toLowerCase()} correctly.`; bad.focus(); return }
      const lines = $$('input, textarea', f).map((x) => `${$(`label[for="${x.id}"]`, f).textContent}: ${x.value.trim()}`)
      const subj = f.subject && f.subject.value ? f.subject.value : f.dataset.subject
      window.location.href = `mailto:${f.dataset.mailto}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(lines.join('\n'))}`
      msg.textContent = 'Your email app should open with the message ready to send.'
    })
  })
}
