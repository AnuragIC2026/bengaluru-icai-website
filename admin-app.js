// Website admin screens. The forms are drawn from the list of sections the server sends (admin/src/schema.js).
// All text goes in as text, never as HTML, so nothing typed here can run.

const $app = document.getElementById('app')
let user = null
let schema = null
let overview = null
let dirty = false

// ---------- small helpers ----------
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
    else if (k === 'class') el.className = v
    else if (['value', 'checked', 'disabled', 'hidden', 'required', 'multiple', 'open'].includes(k)) el[k] = v
    else el.setAttribute(k, v === true ? '' : v)
  }
  el.append(...kids.flat(3).filter((x) => x !== null && x !== undefined && x !== false))
  return el
}
let toastTimer
function toast(text, bad) {
  clearTimeout(toastTimer)
  document.getElementById('toast').replaceChildren(h('div', { class: bad ? 'bad' : '' }, text))
  toastTimer = setTimeout(() => document.getElementById('toast').replaceChildren(), bad ? 7000 : 3500)
}
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : 'Never')
const day = (iso) => (/^\d{4}-\d\d-\d\d$/.test(iso) ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : iso)
const today = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10)
const bySection = (key) => schema.sections.find((s) => s.key === key)

async function api(method, url, body) {
  const form = body instanceof FormData
  let r
  try {
    r = await fetch(`/api${url}`, { method, headers: { 'x-requested-with': 'fetch', ...(body && !form ? { 'content-type': 'application/json' } : {}) }, body: form ? body : body && JSON.stringify(body) })
  } catch {
    throw new Error('No connection. Check your internet and try again.')
  }
  const data = await r.json().catch(() => ({}))
  if (r.status === 401 && user && url !== '/login') {
    // The session ended while someone was working. Log in on top of the page, so nothing typed is lost.
    await gate(true)
    return api(method, url, body)
  }
  if (!r.ok) throw Object.assign(new Error(data.error || (r.status === 413 ? 'That file is too big.' : 'Something went wrong. Please try again.')), { status: r.status, fields: data.fields })
  return data
}
// Runs a button's work once, with the button off meanwhile.
const busy = (fn) => async (ev) => {
  ev?.preventDefault?.()
  const b = ev?.submitter || ev?.currentTarget
  if (b) b.disabled = true
  try {
    await fn(ev)
  } catch (e) {
    toast(e.message, true)
  } finally {
    if (b) b.disabled = false
  }
}

// Asks a question. Gives back false, or true (or what the body function returns).
function ask(title, text, yes = 'Yes', { danger, body, result, only, no = 'Cancel' } = {}) {
  return new Promise((done) => {
    let answer = false
    const d = h('dialog', { 'aria-labelledby': 'ask-h', onclose: () => { d.remove(); done(answer) } },
      h('form', { method: 'dialog', onsubmit: (e) => { if (e.submitter?.value === 'yes') answer = result ? result() : true } },
        h('h2', { id: 'ask-h' }, title), text && h('p', {}, text), body,
        h('div', { class: 'acts' }, !only && h('button', { class: 'btn', value: 'no', formnovalidate: true }, no), h('button', { class: `btn ${danger ? 'danger' : 'primary'}`, value: 'yes' }, yes))))
    document.body.append(d)
    d.showModal()
  })
}
const leaveOk = async () => !dirty || ask('Leave without saving?', 'The changes on this screen are not saved yet.', 'Leave', { danger: true, no: 'Stay' })
addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault() })

// ---------- login ----------
function gate(over) {
  return new Promise((done) => {
    const email = h('input', { id: 'g-email', type: 'email', autocomplete: 'username', required: true, value: user?.email || '' })
    const pass = h('input', { id: 'g-pass', type: 'password', autocomplete: 'current-password', required: true })
    const code = h('input', { id: 'g-code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7 })
    const codeBox = h('div', { class: 'f', hidden: true }, h('label', { for: 'g-code' }, '6 digit code from your authenticator app'), code)
    const err = h('p', { class: 'err', role: 'alert' })
    const box = h('div', { class: `gate${over ? ' over' : ''}` }, h('form', {
      onsubmit: busy(async () => {
        err.textContent = ''
        try {
          const r = await api('POST', '/login', { email: email.value, password: pass.value, code: code.value })
          if (r.needCode) {
            codeBox.hidden = false
            code.focus()
            return
          }
          // Someone else logged in on this screen: start fresh, so one person's typing is not saved under another name.
          if (over && r.user.email !== user.email) {
            dirty = false
            location.reload()
            return
          }
          user = r.user
          box.remove()
          done()
        } catch (e) {
          err.textContent = e.message
          code.value = ''
        }
      }),
    }, h('img', { src: 'img/icai-emblem.png', alt: 'ICAI emblem' }),
    h('div', {}, h('h1', {}, over ? 'Please log in again' : 'Website admin'), h('p', {}, over ? 'Your work on this page is still here.' : 'ICAI Bengaluru Branch (SIRC)')),
    h('div', { class: 'f' }, h('label', { for: 'g-email' }, 'Email'), email),
    h('div', { class: 'f' }, h('label', { for: 'g-pass' }, 'Password'), pass), codeBox, err,
    h('button', { class: 'btn primary' }, 'Log in')))
    if (over) document.body.append(box)
    else $app.replaceChildren(box)
    ;(email.value ? pass : email).focus()
  })
}

function setupPassword() {
  return new Promise((done) => $app.replaceChildren(h('div', { class: 'gate' }, passwordForm('Choose your own password', 'The temporary one only works until you do.', done))))
}
function passwordForm(title, text, done) {
  const [old, pw, again] = ['current-password', 'new-password', 'new-password'].map((ac, i) => h('input', { id: `p-${i}`, type: 'password', autocomplete: ac, required: true }))
  const err = h('p', { class: 'err', role: 'alert' })
  return h('form', {
    onsubmit: busy(async () => {
      err.textContent = ''
      if (pw.value !== again.value) { err.textContent = 'The two new passwords are not the same.'; return }
      try {
        user = await api('POST', '/password', { old: old.value, password: pw.value })
        done()
      } catch (e) { err.textContent = e.message }
    }),
  }, h('div', {}, h('h1', {}, title), h('p', {}, text)),
  [[old, 'Current password'], [pw, 'New password, 12 characters or more'], [again, 'New password again']].map(([i, l]) => h('div', { class: 'f' }, h('label', { for: i.id }, l), i)),
  err, h('button', { class: 'btn primary' }, 'Save password'))
}
async function setupTwoStep(cancel) {
  const { key, qr } = await api('POST', '/twostep/start')
  return new Promise((done) => {
    const c = h('canvas', { class: 'qr', width: (qr.length + 8) * 6, height: (qr.length + 8) * 6, role: 'img', 'aria-label': 'QR code for your authenticator app' })
    const g = c.getContext('2d')
    g.fillStyle = '#fff'
    g.fillRect(0, 0, c.width, c.height)
    g.fillStyle = '#000'
    qr.forEach((line, r) => [...line].forEach((v, x) => v === '1' && g.fillRect((x + 4) * 6, (r + 4) * 6, 6, 6)))
    const code = h('input', { id: 't-code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7, required: true })
    const err = h('p', { class: 'err', role: 'alert' })
    $app.replaceChildren(h('div', { class: 'gate' }, h('form', {
      onsubmit: busy(async () => {
        err.textContent = ''
        try { user = await api('POST', '/twostep/confirm', { code: code.value }); done() } catch (e) { err.textContent = e.message }
      }),
    }, h('div', {}, h('h1', {}, 'Set up two-step login'), h('p', {}, 'Scan this with Google Authenticator, Microsoft Authenticator or a similar app on your phone.')), c,
    h('p', { class: 'small' }, 'Cannot scan it? Type this key into the app:'), h('p', { class: 'key small' }, key),
    h('div', { class: 'f' }, h('label', { for: 't-code' }, '6 digit code the app shows'), code), err,
    h('button', { class: 'btn primary' }, 'Turn on'), cancel && h('button', { class: 'btn', type: 'button', onclick: done }, 'Not now'))))
    code.focus()
  })
}

// ---------- page frame ----------
let $main, $nav, $state, $pubBtn
async function refresh() {
  overview = await api('GET', '/overview')
  const n = overview.changed.length
  $state.textContent = n ? `${n === 1 ? '1 section has' : `${n} sections have`} changes that are not live yet` : 'The website is up to date'
  $state.className = `state${n ? ' has' : ''}`
  $pubBtn.disabled = !n
  for (const a of $nav.querySelectorAll('a[data-key]')) {
    a.querySelector('.dot')?.remove()
    if (overview.changed.some((c) => c.key === a.dataset.key)) a.append(h('span', { class: 'dot', title: 'Not live yet' }))
  }
}
async function preview(path = '') {
  if (dirty) return toast('Save your changes first, then preview.', true)
  // Opened before the wait, or the browser blocks it as a pop-up.
  const w = open('', '_blank')
  if (w) w.document.title = 'Making the preview'
  try {
    const { url } = await api('POST', '/preview')
    if (w) { w.opener = null; w.location = url + path } else location = url + path
  } catch (e) {
    w?.close()
    throw e
  }
}
async function publish() {
  if (dirty) return toast('Save your changes first, then publish.', true)
  await refresh()
  if (!overview.changed.length) return
  if (!(await ask('Publish to the website?', `These go live for everyone:\n\n${overview.changed.map((c) => c.label).join('\n')}`, 'Publish'))) return
  toast('Publishing')
  await api('POST', '/publish')
  toast('Published. The website is updated.')
  await refresh()
  if (['', 'versions'].includes(location.hash.replace(/^#\/?/, ''))) route()
}
function frame() {
  const link = (to, label, key) => h('a', { href: `#/${to}`, 'data-key': key }, label)
  $nav = h('nav', { 'aria-label': 'Sections' }, link('', 'Overview'), link('queries', 'Queries'), link('subscribers', 'Subscribers'),
    schema.groups.map((g) => h('details', {}, h('summary', {}, g), schema.sections.filter((s) => s.group === g).map((s) => link(s.key, s.label, s.key)))),
    h('details', {}, h('summary', {}, 'Settings'), link('versions', 'Past versions'), user.role === 'admin' && [link('logins', 'Logins'), link('log', 'Activity log')], link('me', 'My login')))
  $state = h('span', { class: 'state', role: 'status' })
  $pubBtn = h('button', { class: 'btn primary', onclick: busy(async () => { await publish(); queueMicrotask(() => { $pubBtn.disabled = !overview.changed.length }) }) }, 'Publish')
  $main = h('main', { class: 'in', id: 'main', tabindex: -1 })
  const shell = h('div', { class: 'shell' },
    h('aside', { class: 'side' }, h('div', { class: 'brand' }, h('img', { src: 'img/icai-emblem.png', alt: '' }), h('div', {}, h('b', {}, 'ICAI Bengaluru Branch (SIRC)'), h('small', {}, 'Website admin'))), $nav,
      h('div', { class: 'who' }, h('a', { href: '#/me' }, user.name), h('button', { type: 'button', onclick: busy(async () => { if (!(await leaveOk())) return; dirty = false; await api('POST', '/logout'); location.hash = ''; location.reload() }) }, 'Log out'))),
    h('div', { class: 'main', onclick: () => shell.classList.remove('open') },
      h('div', { class: 'pub' }, h('button', { class: 'btn sm menu', type: 'button', onclick: (e) => { e.stopPropagation(); shell.classList.toggle('open') } }, 'Menu'), $state, h('button', { class: 'btn', onclick: busy(() => preview()) }, 'Preview'), $pubBtn), $main))
  $nav.addEventListener('click', (e) => e.target.closest('a') && shell.classList.remove('open'))
  $app.replaceChildren(shell)
}
const head = (title, help, ...acts) => h('div', { class: 'head' }, h('div', {}, h('h1', {}, title), help && h('p', {}, help)), h('div', { class: 'acts' }, acts))

// ---------- overview ----------
async function home() {
  const quick = [['notices/new', 'Add a notice', 'Shown on the home page'], ['newsletters/new', 'Add a newsletter', 'Upload the PDF and a cover'], ['gallery', 'Add photos', 'Several at a time'], ['chairperson', "Chairperson's message", 'Update it each month'], ['banners', 'Home page banners', 'Conferences and big events'], ['pIttExam', 'ITT exam dates', 'Notice and schedule']]
  show(head(`Hello, ${user.name.split(' ')[0]}`, 'Save your changes, check the preview, then publish. Events are managed in the event portal and show on the website by themselves.', h('a', { class: 'btn', href: schema.siteUrl, target: '_blank', rel: 'noopener' }, 'Open the website')),
    h('div', { class: 'quick' }, quick.map(([to, t, s]) => h('a', { href: `#/${to}` }, h('b', {}, t), h('span', {}, s)))),
    h('section', { class: 'panel' }, h('div', { class: 'panel-h' }, h('h2', {}, 'Not live yet')),
      overview.changed.length ? h('ul', { class: 'rows' }, overview.changed.map((c) => h('li', {}, h('div', { class: 't' }, h('a', { href: `#/${c.key}` }, c.label), h('small', {}, `Last change by ${c.by}, ${when(c.at)}`))))) : h('p', { class: 'empty' }, 'Everything you saved is on the website.')),
    h('section', { class: 'panel' }, h('div', { class: 'panel-h' }, h('h2', {}, 'Last published'), h('a', { href: '#/versions' }, 'All versions')), releaseRows(overview.releases)))
}
const releaseRows = (list, restore) => h('ul', { class: 'rows' }, list.map((r, i) => h('li', {}, h('div', { class: 't' }, h('b', {}, when(r.at)), i === 0 && h('span', { class: 'tag green' }, 'Live now'), h('small', {}, `${r.note}, by ${r.who}`)), restore && i > 0 && h('button', { class: 'btn sm', onclick: busy(() => restore(r)) }, 'Bring back'))))

// ---------- lists ----------
async function listScreen(s) {
  let items = await api('GET', `/s/${s.key}`)
  const find = h('input', { class: 'find', type: 'search', placeholder: 'Search', 'aria-label': 'Search this list', oninput: draw })
  const body = h('div')
  async function reorder(from, to) {
    const next = [...items]
    next.splice(to, 0, next.splice(from, 1)[0])
    await api('PUT', `/s/${s.key}/order`, { ids: next.map((x) => x.id) })
    items = next
    draw()
    refresh()
  }
  function draw() {
    const q = find.value.trim().toLowerCase()
    const seen = items.filter((x) => !q || s.fields.some((f) => String(x[f.name] ?? '').toLowerCase().includes(q)))
    body.replaceChildren(seen.length ? h('ul', { class: 'rows' }, seen.map((x) => {
      const i = items.indexOf(x)
      const name = x[s.title] || 'Untitled'
      const over = x.until && x.until < today()
      return h('li', { class: x.hidden || over ? 'off' : '' },
        s.image && (x[s.image] ? h('img', { class: 'thumb', src: x[s.image].src, alt: '', loading: 'lazy' }) : h('span', { class: 'thumb' })),
        h('div', { class: 't' }, h('a', { href: `#/${s.key}/${x.id}` }, name), x.hidden && h('span', { class: 'tag' }, 'Hidden'), over && h('span', { class: 'tag' }, 'Ended'), x.isNew && h('span', { class: 'tag amber' }, 'New tag'), s.sub && x[s.sub] && h('small', {}, day(x[s.sub]))),
        !q && h('div', { class: 'move' }, h('button', { type: 'button', title: 'Move to the top', 'aria-label': `Move ${name} to the top`, disabled: i === 0, onclick: busy(() => reorder(i, 0)) }, '\u21C8'), h('button', { type: 'button', title: 'Move up', 'aria-label': `Move ${name} up`, disabled: i === 0, onclick: busy(() => reorder(i, i - 1)) }, '\u2191'), h('button', { type: 'button', title: 'Move down', 'aria-label': `Move ${name} down`, disabled: i === items.length - 1, onclick: busy(() => reorder(i, i + 1)) }, '\u2193')),
        h('a', { class: 'btn sm', href: `#/${s.key}/${x.id}`, 'aria-label': `Edit ${name}` }, 'Edit'))
    })) : h('p', { class: 'empty' }, q ? 'Nothing matches your search.' : `No ${s.one} here yet.`))
  }
  async function bulk() {
    const files = h('input', { id: 'b-files', type: 'file', accept: 'image/jpeg,image/png,image/webp', multiple: true, required: true })
    const cap = h('input', { id: 'b-cap', maxlength: 300, required: true })
    const kw = h('input', { id: 'b-kw', maxlength: 200, placeholder: 'For example: investiture, Bengaluru' })
    const ok = await ask('Add photos', 'Pick one or more photos from the same event. They share this caption, and their file names are made from it.', 'Upload', { result: () => ({ files: [...files.files], caption: cap.value, keywords: kw.value }), body: [h('div', { class: 'f' }, h('label', { for: 'b-files' }, 'Photos'), files), h('div', { class: 'f' }, h('label', { for: 'b-cap' }, 'Caption'), cap), h('div', { class: 'f' }, h('label', { for: 'b-kw' }, 'Keywords', h('span', { class: 'opt' }, ' (optional)')), kw, h('p', { class: 'help' }, 'With commas between them. Written into the picture files.'))] })
    if (!ok) return
    let done = 0
    try {
      // Last one first, because each new photo goes to the top.
      for (const f of ok.files.reverse()) {
        toast(`Uploading photo ${done + 1} of ${ok.files.length}`)
        const up = await send('picture', f, 1400, { slug: ok.caption, alt: ok.caption, keywords: ok.keywords })
        await api('POST', `/s/${s.key}`, { image: up.image, caption: ok.caption })
        done++
      }
      toast(`${done} ${done === 1 ? 'photo' : 'photos'} added`)
    } catch (e) {
      toast(`${done} of ${ok.files.length} photos added, then it stopped. ${e.message}`, true)
    }
    items = await api('GET', `/s/${s.key}`)
    draw()
    refresh()
  }
  show(head(s.label, s.help, h('button', { class: 'btn', onclick: busy(() => preview(s.page)) }, 'Preview page'), s.bulk ? h('button', { class: 'btn primary', onclick: busy(bulk) }, 'Add photos') : h('a', { class: 'btn primary', href: `#/${s.key}/new` }, `Add ${/^[aeiou]/.test(s.one) ? 'an' : 'a'} ${s.one}`)),
    h('section', { class: 'panel' }, h('div', { class: 'panel-h' }, find, h('span', { class: 'muted' }, `${items.length} in all`)), body))
  draw()
}

// ---------- forms ----------
async function send(kind, file, size, details = {}) {
  const max = kind === 'picture' ? schema.maxPictureMb : schema.maxPdfMb
  if (file.size > max * 1048576) throw new Error(`That file is too big. The limit is ${max} MB.`)
  const f = new FormData()
  for (const [k, v] of Object.entries(details)) if (v) f.append(k, v)
  f.append('file', file)
  return api('POST', `/upload/${kind}${size ? `?size=${size}` : ''}`, f)
}
const mb = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)
const savedText = (what, r) => (r.before && r.bytes < r.before * 0.95 ? `${what} uploaded and made smaller: ${mb(r.before)} to ${mb(r.bytes)}. Save to keep it.` : `${what} uploaded. Save to keep it.`)
const DOC_TYPES = '.pdf,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation'
const docKind = (file) => (/\.pptx$/i.test(file.name) ? 'pptx' : /\.pdf$/i.test(file.name) || file.type === 'application/pdf' ? 'pdf' : '')
const mediaName = (link) => (String(link || '').match(/^media\/([a-z0-9-]+\.(?:pdf|pptx|webp))$/) || [])[1] || ''
// "GST_workshop-final (2).pdf" becomes "GST workshop final", a starting point for the title
const fromFileName = (n) => n.replace(/\.[a-z0-9]+$/i, '').replace(/[_+]+/g, ' ').replace(/\s*\(\d+\)$/, '').replace(/\s+/g, ' ').trim()

// The optional search details of one file. kind: 'doc', 'picture' or 'photos' (many pictures at once).
// With a name it edits a file already uploaded, where the file name can no longer change.
function detailsBox(kind, preset = {}, existing = false) {
  const n = ++uid
  const box = (key, label, input, help) => { input.id = `d-${key}-${n}`; return h('div', { class: 'f' }, h('label', { for: input.id }, label, h('span', { class: 'opt' }, ' (optional)')), input, help && h('p', { class: 'help' }, help)) }
  const ins = {}
  const parts = []
  if (kind === 'doc') {
    ins.title = h('input', { value: preset.title || '', maxlength: 200 })
    parts.push(box('title', 'Title', ins.title, 'Shown in the browser tab and in Google results for the file. Written into the file.'))
    ins.summary = h('textarea', { class: 'area', value: preset.summary || '', maxlength: 300, rows: 3 })
    parts.push(box('summary', 'Short summary', ins.summary, 'One or two plain sentences on what the reader will find. Shown under the title on the website, and read by Google and AI answer tools.'))
  }
  if (kind === 'picture') {
    ins.alt = h('input', { value: preset.alt || '', maxlength: 250 })
    parts.push(box('alt', 'What the picture shows', ins.alt, 'For Google Images and for visitors who cannot see the picture. Used where the page has no words of its own for it.'))
  }
  ins.keywords = h('input', { value: preset.keywords || '', maxlength: 200, placeholder: 'For example: GST, input tax credit, GSTR-9' })
  parts.push(box('keywords', 'Keywords', ins.keywords, kind === 'doc' ? 'With commas between them. Written into the file and used by the search box on the page. Google gives them little weight, so the title and summary matter more.' : 'With commas between them. Written into the picture file.'))
  if (!existing) {
    ins.slug = h('input', { value: preset.slug || '', maxlength: 100, placeholder: kind === 'doc' ? 'Made from the title if left empty' : 'For example: investiture ceremony 2026' })
    const shown = h('p', { class: 'help' })
    const ext = kind === 'doc' ? (preset.ext || 'pdf') : 'webp'
    const show = () => {
      const base = (ins.slug.value || ins.title?.value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '')
      shown.textContent = base ? `The address will end in ${base}-xxxx.${ext}${kind === 'photos' ? ', one per photo' : ''}` : 'Left empty, the file gets a random name.'
    }
    ins.slug.addEventListener('input', show)
    ins.title?.addEventListener('input', show)
    show()
    parts.push(h('div', { class: 'f' }, h('label', { for: (ins.slug.id = `d-slug-${n}`) }, kind === 'photos' ? 'File names start with' : 'File name', h('span', { class: 'opt' }, ' (optional)')), ins.slug, shown))
  } else {
    parts.push(h('p', { class: 'help gap' }, 'Changes show on the website after the next Publish. What was written into the file and its name stay as they were uploaded: to change those, upload the file again.'))
  }
  return { body: parts, get: () => Object.fromEntries(Object.entries(ins).map(([k, i]) => [k, i.value.trim()])) }
}
// Asks for the details before an upload. Gives back the details, or null when the upload is cancelled.
async function askDetails(kind, file, preset = {}) {
  const what = kind === 'doc' ? (docKind(file) === 'pptx' ? 'PowerPoint' : 'PDF') : 'picture'
  const box = detailsBox(kind, { ...preset, ext: docKind(file) || 'pdf' })
  const r = await ask(`Upload ${file.name}`, `Search details help Google and AI answer tools find this ${what}. All boxes are optional: leave them empty to upload it as it is.`, 'Upload', { body: box.body, result: box.get })
  return r || null
}
async function editDetails(name, kind) {
  const cur = await api('GET', `/files/${encodeURIComponent(name)}`)
  const box = detailsBox(kind, cur, true)
  const r = await ask('Search details', `${cur.original}, ${mb(cur.bytes)}${cur.before > cur.bytes ? ` (was ${mb(cur.before)})` : ''}`, 'Save details', { body: box.body, result: box.get })
  if (!r) return
  await api('PUT', `/files/${encodeURIComponent(name)}`, r)
  toast('Search details saved. They show on the website after the next Publish.')
}
const pick = (accept) => new Promise((done) => {
  const i = h('input', { type: 'file', accept, onchange: () => done(i.files[0]), oncancel: () => done(null) })
  i.click()
})
const touch = () => { dirty = true }
let uid = 0

// Each editor gives back { el, get }. The box with data-path shows the error for that field.
function editor(f, v, id, bare) {
  const common = { id, 'aria-label': bare ? f.label : undefined, oninput: touch }
  switch (f.type) {
    case 'text': { const el = h('input', { ...common, value: v ?? '', maxlength: f.max }); return { el, get: () => el.value } }
    case 'date': { const el = h('input', { ...common, type: 'date', value: v ?? '' }); return { el, get: () => el.value } }
    case 'number': { const el = h('input', { ...common, type: 'number', step: 'any', value: v ?? '' }); return { el, get: () => el.value } }
    case 'area': { const el = h('textarea', { ...common, class: 'area', value: v ?? '', maxlength: f.max }); return { el, get: () => el.value } }
    case 'select': { const el = h('select', common, f.options.map(([k, l]) => h('option', { value: k }, l))); el.value = v ?? f.options[0][0]; return { el, get: () => el.value } }
    case 'bool': { const i = h('input', { id, type: 'checkbox', checked: v === true, onchange: touch }); return { el: h('label', { class: 'check' }, i, f.label), get: () => i.checked } }
    case 'page': return pageEditor(f, v, common)
    case 'link': {
      const i = h('input', { ...common, value: v ?? '', placeholder: 'https://' })
      const det = h('button', { class: 'btn', type: 'button', title: 'Title, summary and keywords of this file', onclick: busy(() => editDetails(mediaName(i.value), 'doc')) }, bare ? 'Details' : 'Search details')
      const showDet = () => { det.hidden = !/\.(pdf|pptx)$/.test(mediaName(i.value)) }
      i.addEventListener('input', showDet)
      const up = (f.pdf || bare) && h('button', { class: 'btn', type: 'button', onclick: busy(async () => {
        const file = await pick(DOC_TYPES)
        if (!file) return
        const kind = docKind(file)
        if (!kind) throw new Error('Choose a PDF or a PowerPoint (.pptx) file. Old .ppt files: save them as .pptx or PDF first.')
        const details = await askDetails('doc', file, { title: fromFileName(file.name) })
        if (!details) return
        const what = kind === 'pptx' ? 'PowerPoint' : 'PDF'
        toast(`Uploading the ${what} and making it smaller. Big files take a minute.`)
        const r = await send(kind, file, 0, details)
        i.value = r.link
        touch()
        showDet()
        toast(savedText(what, r) + (r.removed ? ' Files attached inside it, or links to files on someone\'s computer, were taken out.' : ''))
      }) }, bare ? 'File' : 'Upload a PDF or PowerPoint')
      showDet()
      return { el: h('div', { class: 'linkbox' }, i, up, det), get: () => i.value }
    }
    case 'image': {
      let cur = v?.src ? v : null
      const el = h('div', { class: 'pic' })
      const draw = () => el.replaceChildren(...[cur && h('img', { src: cur.src, alt: 'Current picture' }), h('div', { class: 'acts' }, h('button', { class: 'btn', type: 'button', id, onclick: busy(async () => {
        const file = await pick('image/jpeg,image/png,image/webp')
        if (!file) return
        const details = await askDetails('picture', file)
        if (!details) return
        toast('Uploading the picture')
        const r = await send('picture', file, f.size, details)
        cur = r.image
        touch()
        draw()
        toast(savedText('Picture', r))
      }) }, cur ? 'Change picture' : 'Upload a picture'), cur && mediaName(cur.src) && h('button', { class: 'btn', type: 'button', onclick: busy(() => editDetails(mediaName(cur.src), 'picture')) }, 'Search details'), cur && !f.required && h('button', { class: 'btn danger', type: 'button', onclick: () => { cur = null; touch(); draw() } }, 'Remove'))].filter(Boolean))
      draw()
      return { el, get: () => cur }
    }
    case 'lines': {
      const box = h('div')
      const rows = []
      const add = (t) => {
        const i = h('input', { value: t, maxlength: f.max, 'aria-label': f.label, oninput: touch })
        const row = { i, el: h('div', { class: 'line' }, i, h('button', { class: 'x', type: 'button', 'aria-label': 'Remove this line', onclick: () => { rows.splice(rows.indexOf(row), 1); row.el.remove(); touch() } }, '\u2715')) }
        rows.push(row)
        box.append(row.el)
        return i
      }
      ;(v || []).forEach(add)
      return { el: h('div', {}, box, h('button', { class: 'btn sm', type: 'button', id, onclick: () => add('').focus() }, 'Add a line')), get: () => rows.map((r) => r.i.value) }
    }
    case 'rows': return rowsEditor(f, v, id)
    case 'photos': return photosEditor(f, v, id)
  }
  throw new Error(f.type)
}

// The photos of a gallery album: pick many at once, each gets a box for what it shows
function photosEditor(f, v, id) {
  const grid = h('div', { class: 'photos' })
  let items = []
  const count = h('span', { class: 'muted' })
  const redraw = () => { grid.replaceChildren(...items.map((x) => x.el)); count.textContent = `${items.length} ${items.length === 1 ? 'photo' : 'photos'}` }
  const move = (x, by) => {
    const i = items.indexOf(x)
    if (!items[i + by]) return
    items.splice(i + by, 0, items.splice(i, 1)[0])
    redraw(); touch()
  }
  const add = (d) => {
    const alt = h('input', { value: d.alt || '', maxlength: 250, placeholder: 'What the photo shows', 'aria-label': 'What the photo shows', oninput: touch })
    const x = { image: d.image, alt }
    x.el = h('figure', { class: 'ph' }, h('img', { src: d.image.src, alt: '' }), alt,
      h('div', { class: 'ph-acts' },
        h('button', { class: 'x', type: 'button', title: 'Move earlier', 'aria-label': 'Move this photo earlier', onclick: () => move(x, -1) }, '\u2190'),
        h('button', { class: 'x', type: 'button', title: 'Move later', 'aria-label': 'Move this photo later', onclick: () => move(x, 1) }, '\u2192'),
        h('button', { class: 'x', type: 'button', title: 'Remove', 'aria-label': 'Remove this photo', onclick: () => { items = items.filter((y) => y !== x); redraw(); touch() } }, '\u2715')))
    items.push(x)
  }
  ;(v || []).forEach(add)
  redraw()
  const upload = busy(async () => {
    const input = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', multiple: true })
    const files = await new Promise((ok) => { input.onchange = () => ok([...input.files]); input.click() })
    if (!files.length) return
    const box = detailsBox('photos')
    const details = await ask(`Upload ${files.length} ${files.length === 1 ? 'photo' : 'photos'}`, 'Optional. The words under each photo, for what it shows, go in the boxes under the photos after the upload.', 'Upload', { body: box.body, result: box.get })
    if (!details) return
    let done = 0
    try {
      for (const file of files) {
        toast(`Uploading photo ${done + 1} of ${files.length}`)
        add({ image: (await send('picture', file, 1400, details)).image })
        done++
        redraw()
      }
      toast(`${done} ${done === 1 ? 'photo' : 'photos'} added. Save to keep them.`)
    } catch (e) {
      toast(`${done} of ${files.length} photos added, then it stopped. ${e.message}`, true)
    }
    touch()
  })
  return { el: h('div', {}, grid, h('div', { class: 'acts' }, h('button', { class: 'btn', type: 'button', id, onclick: upload }, 'Add photos'), count)), get: () => items.map((x) => ({ image: x.image, alt: x.alt.value })) }
}

function pageEditor(f, v, common) {
  const ta = h('textarea', { ...common, class: 'page', value: v ?? '' })
  const put = (text, a, b) => {
    ta.focus()
    ta.setRangeText(text, a, b, 'end')
    touch()
  }
  const lines = (mark) => () => {
    const a = ta.value.lastIndexOf('\n', ta.selectionStart - 1) + 1
    let b = ta.value.indexOf('\n', ta.selectionEnd)
    if (b < 0) b = ta.value.length
    put(ta.value.slice(a, b).split('\n').map((l) => (l.trim() || a === b ? mark + l.replace(/^(#{1,3} |- |> )/, '') : l)).join('\n'), a, b)
  }
  const sel = () => ta.value.slice(ta.selectionStart, ta.selectionEnd)
  const addLink = async () => {
    const [a, b] = [ta.selectionStart, ta.selectionEnd]
    const text = h('input', { id: 'l-t', value: sel(), required: true })
    const url = h('input', { id: 'l-u', placeholder: 'https://', required: true })
    const ok = await ask('Add a link', '', 'Add', { result: () => [text.value.replace(/[[\]]/g, ''), url.value.trim()], body: [h('div', { class: 'f' }, h('label', { for: 'l-t' }, 'Words to show'), text), h('div', { class: 'f' }, h('label', { for: 'l-u' }, 'Web address or email'), url)] })
    if (!ok) return
    const to = /^[^\s@:/]+@[^\s@:/]+$/.test(ok[1]) ? `mailto:${ok[1]}` : /^(\w+:|[a-z0-9-]+\.html|media\/)/i.test(ok[1]) ? ok[1] : `https://${ok[1]}`
    put(`[${ok[0]}](${to.replace(/\s/g, '%20')})`, a, b)
  }
  const tool = (label, fn) => h('button', { class: 'btn sm', type: 'button', onclick: fn }, label)
  return { el: h('div', {}, h('div', { class: 'tools' }, tool('Heading', lines('## ')), tool('Small heading', lines('### ')), tool('List', lines('- ')), tool('Quote', lines('> ')), tool('Bold', () => put(`**${sel() || 'text'}**`, ta.selectionStart, ta.selectionEnd)), tool('Link', addLink)), ta), get: () => ta.value }
}

function rowsEditor(f, v, id) {
  const body = h('tbody')
  let rows = []
  const move = (row, by) => {
    const i = rows.indexOf(row)
    if (!rows[i + by]) return
    rows.splice(i + by, 0, rows.splice(i, 1)[0])
    body.replaceChildren(...rows.map((r) => r.el))
    touch()
  }
  const add = (d) => {
    const eds = f.columns.map((c) => [c.name, editor(c, d[c.name], `f${++uid}`, true)])
    const row = { eds, get: () => Object.fromEntries(eds.map(([k, x]) => [k, x.get()])) }
    row.el = h('tr', {}, eds.map(([k, x]) => h('td', { 'data-col': k }, x.el)), h('td', {}, h('button', { class: 'x', type: 'button', title: 'Move up', 'aria-label': 'Move this row up', onclick: () => move(row, -1) }, '\u2191'), h('button', { class: 'x', type: 'button', title: 'Remove', 'aria-label': 'Remove this row', onclick: () => { rows = rows.filter((r) => r !== row); row.el.remove(); touch() } }, '\u2715')))
    rows.push(row)
    body.append(row.el)
    return row
  }
  ;(v || []).forEach(add)
  const paste = async () => {
    const ta = h('textarea', { 'aria-label': 'Rows from Excel' })
    const text = await ask('Paste from Excel', `Copy the cells in this order and paste them here: ${f.columns.map((c) => c.label).join(', ')}. This replaces the rows on this screen.`, 'Replace rows', { body: ta, result: () => ta.value })
    if (!text || !text.trim()) return
    const data = text.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split('\t').map((x) => x.trim()))
    if (data.some((r) => r.length !== f.columns.length)) return toast(`Every row needs ${f.columns.length} columns. Nothing was changed.`, true)
    // A heading row is left out: it has words where a number should be.
    const n = f.columns.findIndex((c) => c.type === 'number')
    if (n >= 0 && Number.isNaN(Number(data[0][n]))) data.shift()
    rows = []
    body.replaceChildren()
    data.forEach((r) => add(Object.fromEntries(f.columns.map((c, i) => [c.name, r[i]]))))
    touch()
    toast(`${data.length} rows added. Check them, then save.`)
  }
  return {
    el: h('div', {}, h('div', { class: 'grid' }, h('table', {}, h('thead', {}, h('tr', {}, f.columns.map((c) => h('th', { scope: 'col' }, c.label)), h('th', {}))), body)),
      h('div', { class: 'acts' }, h('button', { class: 'btn sm', type: 'button', id, onclick: () => { add({}).el.querySelector('input, textarea').focus(); touch() } }, f.add || 'Add a row'), f.paste && h('button', { class: 'btn sm', type: 'button', onclick: busy(paste) }, 'Paste from Excel'))),
    get: () => rows.map((r) => r.get()),
    cell: (i, col) => rows[i]?.el.querySelector(`[data-col="${col}"]`),
  }
}

async function formScreen(s, id) {
  const isNew = id === 'new'
  const list = isNew ? [] : await api('GET', `/s/${s.key}`)
  const cur = isNew ? {} : s.kind === 'single' ? list[0] : list.find((x) => x.id === id)
  if (!cur) {
    toast('This was removed by someone else.', true)
    location.hash = `#/${s.key}`
    return
  }
  const fields = s.kind === 'list' ? [...s.fields, { name: 'hidden', label: 'Hide from the website', type: 'bool' }] : s.fields
  const eds = {}
  const boxes = {}
  const form = h('form', { class: 'panel', novalidate: true, onsubmit: busy(save) },
    h('div', { class: 'form' }, fields.map((f) => {
      const fid = `f${++uid}`
      const ed = eds[f.name] = editor(f, cur[f.name], fid)
      return boxes[f.name] = h('div', { class: 'f' }, f.type !== 'bool' && h('label', { for: fid }, f.label, !f.required && ['text', 'link', 'image', 'area', 'page'].includes(f.type) && h('span', { class: 'opt' }, ' (optional)')), ed.el, f.help && h('p', { class: 'help' }, f.help))
    })),
    h('div', { class: 'save' }, h('button', { class: 'btn primary' }, 'Save'), s.kind === 'list' && h('a', { class: 'btn', href: `#/${s.key}` }, 'Cancel'), h('span', { class: 'muted small' }, isNew ? '' : `Last saved ${when(cur.updatedAt)}`), s.kind === 'list' && !isNew && h('button', { class: 'btn danger', type: 'button', onclick: busy(remove) }, 'Remove')))

  async function save() {
    form.querySelectorAll('.bad').forEach((x) => x.classList.remove('bad'))
    form.querySelectorAll('.err').forEach((x) => x.remove())
    const data = Object.fromEntries(Object.entries(eds).map(([k, x]) => [k, x.get()]))
    try {
      if (isNew) await api('POST', `/s/${s.key}`, data)
      else await api('PUT', `/s/${s.key}/${s.kind === 'single' ? s.key : id}`, { data, version: cur.version })
    } catch (e) {
      if (!e.fields) throw e
      for (const [p, m] of Object.entries(e.fields)) {
        const [name, i, col] = p.split('.')
        const cell = col && eds[name].cell?.(Number(i), col)
        ;(cell || boxes[name]).classList.add('bad')
        if (!col) boxes[name].append(h('p', { class: 'err' }, m))
        else if (!boxes[name].querySelector('.err')) boxes[name].append(h('p', { class: 'err' }, `Row ${Number(i) + 1}: ${m}`))
      }
      form.querySelector('.bad').scrollIntoView({ block: 'center' })
      throw e
    }
    dirty = false
    toast('Saved. Publish to put it on the website.')
    await refresh()
    if (s.kind === 'list') location.hash = `#/${s.key}`
    else await formScreen(s)
  }
  async function remove() {
    if (!(await ask(`Remove this ${s.one}?`, `${cur[s.title]}\n\nIt stays on the website until you publish.`, 'Remove', { danger: true }))) return
    await api('DELETE', `/s/${s.key}/${id}`)
    dirty = false
    toast('Removed. Publish to update the website.')
    await refresh()
    location.hash = `#/${s.key}`
  }
  show(s.kind === 'list' && h('a', { class: 'back', href: `#/${s.key}` }, `Back to ${s.label}`),
    head(s.kind === 'single' ? s.label : isNew ? `New ${s.one}` : `Edit ${s.one}`, s.kind === 'single' && s.help, s.kind === 'single' && h('button', { class: 'btn', onclick: busy(() => preview(s.page)) }, 'Preview page')), form)
}

// ---------- settings ----------
async function versions() {
  const list = await api('GET', '/releases')
  show(head('Past versions', 'The last 60 published versions of the whole website content.'), h('section', { class: 'panel' }, releaseRows(list, async (r) => {
    if (!(await ask('Bring back this version?', `All content goes back to how it was on ${when(r.at)}. Changes saved since then are replaced.\n\nThe website itself changes only when you publish.`, 'Bring back'))) return
    await api('POST', `/releases/${r.id}/restore`)
    await refresh()
    toast('Brought back. Check the preview, then publish.')
  })))
}
// Queries from the contact page. Staff reply by email, then mark them answered, so nothing is left unread.
async function queriesScreen() {
  const { list, keepMonths } = await api('GET', '/queries')
  let want = 'new'
  const counts = () => ({ new: list.filter((q) => !q.answeredAt).length, done: list.filter((q) => q.answeredAt).length, all: list.length })
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Show' })
  const body = h('div')
  function draw() {
    const c = counts()
    seg.replaceChildren(...[['new', 'Not answered'], ['done', 'Answered'], ['all', 'All']].map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === want), onclick: () => { want = k; draw() } }, `${t} (${c[k]})`)))
    const seen = list.filter((q) => want === 'all' || (want === 'new') === !q.answeredAt)
    body.replaceChildren(seen.length ? h('ul', { class: 'queries' }, seen.map((q) => {
      const reply = `mailto:${encodeURIComponent(q.email)}?subject=${encodeURIComponent(`Re: your query to ICAI Bengaluru Branch (SIRC), ${q.topic}`)}`
      return h('li', { class: `panel q${q.answeredAt ? ' off' : ''}` },
        h('div', { class: 'q-h' }, h('div', {}, h('b', {}, q.name), h('span', { class: 'tag' }, q.topic), !q.emailed && h('span', { class: 'tag amber', title: 'The email to the branch has not gone out yet. It is tried again every 10 minutes.' }, 'Not emailed yet'), q.answeredAt && h('span', { class: 'tag green' }, 'Answered')), h('small', { class: 'when' }, when(q.at))),
        h('p', { class: 'q-who' }, h('a', { href: `mailto:${q.email}` }, q.email), q.mobile && [' \u00B7 ', h('a', { href: `tel:${q.mobile.replace(/\s/g, '')}` }, q.mobile)]),
        h('p', { class: 'q-msg' }, q.message),
        q.answeredAt && h('p', { class: 'muted small' }, `Marked answered by ${q.answeredBy}, ${when(q.answeredAt)}`),
        h('div', { class: 'q-acts' },
          h('a', { class: 'btn sm primary', href: reply }, 'Reply by email'),
          h('button', { class: 'btn sm', type: 'button', onclick: busy(async () => { const done = !q.answeredAt; await api('POST', `/queries/${q.id}`, { answered: done }); q.answeredAt = done ? new Date().toISOString() : null; q.answeredBy = done ? user.name : null; toast(done ? 'Marked answered' : 'Marked not answered'); draw() }) }, q.answeredAt ? 'Mark not answered' : 'Mark answered'),
          user.role === 'admin' && h('button', { class: 'btn sm danger', type: 'button', onclick: busy(async () => { if (!(await ask('Delete this query?', `The query from ${q.name} is removed for good.`, 'Delete'))) return; await api('DELETE', `/queries/${q.id}`); list.splice(list.indexOf(q), 1); toast('Deleted'); draw() }) }, 'Delete')))
    })) : h('p', { class: 'empty panel' }, want === 'new' ? 'Nothing waiting. Every query has been answered.' : 'No queries here yet.'))
  }
  draw()
  show(head('Queries', `Sent from the contact page of the website. Reply by email, then mark it answered. Queries are deleted by themselves after ${keepMonths} months.`), seg, body)
}
// Members signed up for branch updates from the e-subscription page
async function subscribersScreen() {
  const { list } = await api('GET', '/subscribers')
  const count = h('span', { class: 'muted' })
  const search = h('input', { type: 'search', placeholder: 'Search by name, number, city or email', 'aria-label': 'Search subscribers', class: 'search' })
  const tbody = h('tbody')
  function draw() {
    const t = search.value.trim().toLowerCase()
    const seen = list.filter((x) => !t || [x.membershipNo, x.surname, x.firstName, x.middleName, x.city, x.email, x.mobile].join(' ').toLowerCase().includes(t))
    count.textContent = `${seen.length} of ${list.length} members`
    tbody.replaceChildren(...(seen.length ? seen.map((x) => h('tr', {},
      h('td', {}, x.membershipNo),
      h('td', {}, h('b', {}, [x.firstName, x.middleName, x.surname].filter(Boolean).join(' ')), h('small', { class: 'muted', style: 'display:block' }, `${x.address}, ${x.city}`)),
      h('td', {}, h('a', { href: `mailto:${x.email}` }, x.email), h('small', { class: 'muted', style: 'display:block' }, x.mobile)),
      h('td', {}, x.emailUpdates ? 'Yes' : 'No'),
      h('td', {}, h('small', {}, when(x.updated))),
      h('td', {}, user.role === 'admin' && h('button', { class: 'btn sm danger', type: 'button', onclick: busy(async () => {
        if (!(await ask('Remove this member?', `${x.firstName} ${x.surname} (${x.membershipNo}) stops getting branch updates and is removed from the list.`, 'Remove'))) return
        await api('DELETE', `/subscribers/${encodeURIComponent(x.membershipNo)}`); list.splice(list.indexOf(x), 1); toast('Removed'); draw()
      }) }, 'Remove')))) : [h('tr', {}, h('td', { colspan: 6, class: 'empty' }, list.length ? 'No one matches that search.' : 'No one has signed up yet.'))]))
  }
  search.addEventListener('input', draw)
  draw()
  show(head('Subscribers', 'Members who signed up for branch updates on the e-subscription page. Signing up again with the same membership number updates their details.'),
    h('div', { class: 'bar' }, search, count, h('button', { class: 'btn primary', type: 'button', onclick: busy(async () => {
      // Fetched, then saved, so a lapsed login shows a message instead of a broken download
      const r = await fetch('/api/subscribers.csv', { credentials: 'same-origin', headers: { 'x-requested-with': 'fetch' } })
      if (!r.ok) { toast(r.status === 401 ? 'Please log in again.' : 'The list could not be downloaded. Please try again.'); return }
      const name = (r.headers.get('content-disposition') || '').match(/filename="(.+?)"/)?.[1] || 'branch-updates-subscribers.csv'
      const a = h('a', { href: URL.createObjectURL(await r.blob()), download: name })
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    }) }, 'Download for Excel')),
    h('div', { class: 'panel tbl-wrap' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ...['M. No.', 'Name and address', 'Email and mobile', 'Email updates', 'Last updated', ''].map((t) => h('th', {}, t)))), tbody)))
}
async function activity() {
  const list = await api('GET', '/activity')
  show(head('Activity log', 'The last 400 things done in the admin.'), h('section', { class: 'panel scroll' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['When', 'Who', 'What', 'IP address'].map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, list.map((a) => h('tr', {}, h('td', { class: 'when' }, when(a.at)), h('td', {}, a.who), h('td', {}, h('b', {}, a.action), a.detail && ` ${a.detail}`), h('td', {}, a.ip)))))))
}
async function logins() {
  const list = await api('GET', '/users')
  const showPw = (email, pw) => ask('Temporary password', '', 'Done', { only: true, body: [h('p', {}, `Give this to ${email} by phone or in person. It is shown only once, and they choose their own password at the first login.`), h('p', { class: 'pw' }, pw)] })
  async function add() {
    const name = h('input', { id: 'u-n', required: true, maxlength: 100 })
    const email = h('input', { id: 'u-e', type: 'email', required: true })
    const role = h('select', { id: 'u-r' }, h('option', { value: 'editor' }, 'Editor: content and publishing'), h('option', { value: 'admin' }, 'Admin: everything, plus logins and the activity log'))
    const ok = await ask('New login', 'One login per person, never shared.', 'Add', { result: () => ({ name: name.value, email: email.value, role: role.value }), body: [[name, 'Name'], [email, 'Email'], [role, 'Role']].map(([i, l]) => h('div', { class: 'f' }, h('label', { for: i.id }, l), i)) })
    if (!ok) return
    const { password } = await api('POST', '/users', ok)
    await showPw(ok.email, password)
    logins()
  }
  show(head('Logins', 'People who can use this admin. The event portal has its own logins.', h('button', { class: 'btn primary', onclick: busy(add) }, 'Add a login')), h('section', { class: 'panel' }, h('ul', { class: 'rows' }, list.map((u) => h('li', {}, h('div', { class: 't' }, h('b', {}, u.name), h('span', { class: 'tag' }, u.role === 'admin' ? 'Admin' : 'Editor'), h('span', { class: `tag ${u.twoStep ? 'green' : 'amber'}` }, u.twoStep ? 'Two-step on' : 'Two-step off'), h('small', {}, `${u.email}, last login: ${when(u.last_login)}`)),
    u.email !== user.email && [h('button', { class: 'btn sm', onclick: busy(async () => {
      if (!(await ask('Reset this login?', `${u.name} is signed out, and gets a new temporary password. Two-step login is set up again.`, 'Reset'))) return
      await showPw(u.email, (await api('POST', `/users/${encodeURIComponent(u.email)}/reset`)).password)
      logins()
    }) }, 'Reset'), h('button', { class: 'btn sm danger', onclick: busy(async () => {
      if (!(await ask('Remove this login?', `${u.name} can no longer use the admin. Their work stays.`, 'Remove', { danger: true }))) return
      await api('DELETE', `/users/${encodeURIComponent(u.email)}`)
      logins()
    }) }, 'Remove')])))))
}
function myLogin() {
  const f = passwordForm('Change password', 'This signs you out on your other devices.', () => { toast('Password changed.'); myLogin() })
  f.className = 'panel form'
  show(head('My login', user.email), h('section', { class: 'panel form' }, h('div', {}, h('h2', {}, 'Two-step login'), h('p', { class: 'muted' }, user.twoStep ? 'On. If you change phones, ask another admin to reset your login.' : 'Off. Turn it on so a stolen password is not enough to get in.')), !user.twoStep && h('div', {}, h('button', { class: 'btn primary', onclick: busy(async () => { await setupTwoStep(true); frame(); await route() }) }, 'Turn on'))), f)
}

// ---------- routing ----------
function show(...kids) {
  dirty = false
  $main.replaceChildren(...kids.filter(Boolean))
  $main.focus({ preventScroll: true })
  scrollTo(0, 0)
  document.title = `${$main.querySelector('h1')?.textContent || 'Website admin'} | ICAI Bengaluru Branch (SIRC)`
}
let here = location.hash
let turn = 0
async function route() {
  const mine = ++turn
  here = location.hash
  const [a = '', b] = location.hash.replace(/^#\/?/, '').split('/')
  for (const l of $nav.querySelectorAll('a')) {
    const on = l.getAttribute('href') === `#/${a}`
    if (on) l.setAttribute('aria-current', 'page')
    else l.removeAttribute('aria-current')
    if (on && l.parentElement.tagName === 'DETAILS') l.parentElement.open = true
  }
  try {
    await refresh()
    if (mine !== turn) return
    const s = bySection(a)
    if (s) await (s.kind === 'single' || b ? formScreen(s, b) : listScreen(s))
    else await ({ versions, queries: queriesScreen, subscribers: subscribersScreen, me: myLogin, ...(user.role === 'admin' ? { logins, log: activity } : {}) }[a] || home)()
  } catch (e) {
    show(h('h1', {}, 'This did not load'), h('p', { class: 'muted' }, e.message), h('p', {}, h('button', { class: 'btn', onclick: route }, 'Try again')))
  }
}
let skip = false
addEventListener('hashchange', async () => {
  if (skip) { skip = false; return }
  if (!$nav || location.hash === here) return
  if (dirty) {
    const to = location.hash
    skip = true
    location.hash = here || '#/'
    if (!(await leaveOk())) return
    dirty = false
    location.hash = to
    return
  }
  route()
})

try {
  user = await api('GET', '/me').catch((e) => { if (e.status === 401) return null; throw e })
  if (!user) await gate()
  while (user.setup) await (user.setup === 'password' ? setupPassword() : setupTwoStep())
  schema = await api('GET', '/schema')
  frame()
  await route()
} catch (e) {
  $app.replaceChildren(h('p', { class: 'boot' }, e.message))
}
