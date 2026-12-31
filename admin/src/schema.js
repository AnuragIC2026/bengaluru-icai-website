// Every screen in the admin is described here. The server checks what is saved against this file, and the
// admin screens are drawn from it. To make something new editable: add it here, add it to data/content.json
// and use it in tools/build_website.py or tools/website_pages.py.
//
// Field types: text, area (a few lines), page (long text with headings, lists and links), link (web address,
// page of this site or uploaded PDF), image, date, number, bool, select, lines (list of short lines),
// rows (small table; columns are fields themselves).

const text = (name, label, more = {}) => ({ name, label, type: 'text', max: 200, ...more })
const area = (name, label, more = {}) => ({ name, label, type: 'area', max: 1500, ...more })
const page = (name, label, more = {}) => ({ name, label, type: 'page', max: 40000, ...more })
const link = (name, label, more = {}) => ({ name, label, type: 'link', max: 1000, ...more })
const image = (name, label, more = {}) => ({ name, label, type: 'image', ...more })
const bool = (name, label, more = {}) => ({ name, label, type: 'bool', ...more })
const date = (name, label, more = {}) => ({ name, label, type: 'date', ...more })
const req = { required: true }

const facts = { name: 'facts', label: 'Key facts', type: 'rows', add: 'Add a fact', columns: [text('label', 'Label', req), text('value', 'Value', req)] }
const notice = area('notice', 'Highlighted notice', { help: 'Shown in a coloured box. Leave empty to hide it. **Two stars** make text bold.' })
const note = area('note', 'Note with contact details', { help: 'Links look like this: [080 4394 4868](tel:+918043944868) or [name@icai.org](mailto:name@icai.org)' })
const links = (name, label) => ({ name, label, type: 'rows', add: 'Add a row', columns: [text('title', 'Name', { ...req, max: 300 }), link('link', 'Link or PDF', req)] })
const until = date('until', 'Last day to show', { help: 'Optional. It comes off the website by itself after this day.' })
const libraryFields = (example) => [text('title', 'Title', { ...req, help: example }), link('link', 'PDF or link', { ...req, pdf: true }), image('cover', 'Cover picture', { size: 560, help: 'Optional. A plain cover with the title is used without one.' })]
const person = (more = []) => [text('name', 'Name', { ...req, help: 'Without CA. in front, the website adds it.' }), text('role', 'Role', req), ...more]

export const GROUPS = ['Home page', 'Library', 'Photos and videos', 'People', 'Students', 'Members', 'Policies and contacts']

export const SECTIONS = [
  // Home page
  { key: 'notices', group: 'Home page', label: 'Notices', kind: 'list', one: 'notice', title: 'title', sub: 'text', page: 'index.html#notices', help: 'News and notices on the home page. The first five also run in the strip at the top.',
    fields: [text('title', 'Title', req), area('text', 'One line about it', { max: 300 }), link('link', 'Link or PDF', { ...req, pdf: true }), bool('isNew', 'Show the New tag'), until] },
  { key: 'banners', group: 'Home page', label: 'Banners', kind: 'list', one: 'banner', title: 'title', sub: 'text', image: 'image', page: 'index.html', help: 'Extra slides in the home page slider, for conferences and big events. Three or fewer works best. The newsletter and office bearer slides update by themselves.',
    fields: [text('title', 'Heading', { ...req, max: 90 }), text('tab', 'Short name for the slide tab', { ...req, max: 24 }), text('kick', 'Small line above the heading', { max: 60 }), area('text', 'Text', { max: 320 }), text('button', 'Button text', { max: 30 }), link('link', 'Button link', { pdf: true }), image('image', 'Picture', { size: 1400 }), text('alt', 'What the picture shows', { max: 250, help: 'Read out to visitors who cannot see the picture.' }), bool('first', 'Show before the Welcome slide'), until] },
  { key: 'home', group: 'Home page', label: 'Home page text', kind: 'single', page: 'index.html',
    fields: [text('term', 'Committee term', { ...req, max: 20, help: 'For example 2026-27. Used on every page that names the term.' }), { name: 'stats', label: 'Numbers', type: 'rows', add: 'Add a number', help: 'The Branch in numbers, on the home page and the About page. Write the number as it should show, for example 23,000+. Four look best.', columns: [text('value', 'Number', { ...req, max: 12 }), text('label', 'What it counts', { ...req, max: 40 })] }, area('welcome', 'Welcome text', { ...req, max: 2500 }), link('whatsapp', 'WhatsApp channel link', { help: 'The Branch WhatsApp channel, for example https://whatsapp.com/channel/... The icon shows next to Facebook and YouTube once this is filled in.' }), area('chairQuote', "Chairperson's Desk: short statement", { max: 300, help: "Shown on the home page, with a button to the full Chairperson's Communique." }), link('teamVideo', 'Investiture video link')] },
  // Library
  { key: 'newsletters', group: 'Library', label: 'Branch newsletters', kind: 'list', one: 'newsletter', title: 'title', image: 'cover', page: 'newsletters.html', help: 'Newest first. The one at the top is also announced on the home page.', fields: libraryFields('Month and year, for example December 2026') },
  { key: 'sicasaNewsletters', group: 'Library', label: 'SICASA newsletters', kind: 'list', one: 'newsletter', title: 'title', image: 'cover', page: 'sicasa-newsletters.html', fields: libraryFields('Month and year, for example December 2026') },
  { key: 'background', group: 'Library', label: 'Background materials', kind: 'list', one: 'material', title: 'title', sub: 'date', page: 'background-materials.html', fields: [text('title', 'Programme', req), date('date', 'Date of the programme'), link('link', 'PDF or link', { ...req, pdf: true })] },
  { key: 'annual', group: 'Library', label: 'Annual reports', kind: 'list', one: 'report', title: 'title', image: 'cover', page: 'annual-reports.html', fields: libraryFields('The year, for example 2026') },
  { key: 'activity', group: 'Library', label: 'Activity reports', kind: 'list', one: 'report', title: 'title', image: 'cover', page: 'activity-reports.html', fields: libraryFields('The year, for example 2026') },
  // Photos and videos
  { key: 'gallery', group: 'Photos and videos', label: 'Gallery', kind: 'list', one: 'album', title: 'caption', image: 'image', page: 'gallery.html', help: 'One album per event, newest first. Each album gets its own page on the website.',
    fields: [text('caption', 'Album name', { ...req, max: 300, help: 'The event, as people would search for it. For example: Investiture Ceremony 2026-27.' }), image('image', 'Cover photo', { ...req, size: 1400 }), text('alt', 'What the cover photo shows', { max: 250, help: 'Read out to visitors who cannot see the picture.' }),
      area('text', 'About this album', { max: 300, help: 'Optional. One or two lines on the event: shown on the album page and to Google.' }), { name: 'photos', label: 'Photos', type: 'photos', max: 300, help: 'Add many at once. The words under a photo say what it shows: Google and screen readers use them.' }] },
  { key: 'media', group: 'Photos and videos', label: 'Media corner', kind: 'list', one: 'clipping', title: 'paper', sub: 'date', image: 'image', page: 'media.html', fields: [image('image', 'Clipping', { ...req, size: 1600 }), text('paper', 'Newspaper', req), date('date', 'Date', req), text('alt', 'What the clipping shows', { max: 250, help: 'Read out to visitors who cannot see the picture. Say what it shows, so two photos of one event read differently.' })] },
  { key: 'albums', group: 'Photos and videos', label: 'Video albums', kind: 'list', one: 'album', title: 'title', image: 'image', page: 'icai-tube.html', help: 'Each album links to a YouTube playlist.', fields: [text('title', 'Album name', req), link('link', 'YouTube playlist link', req), { name: 'count', label: 'Number of videos', type: 'number', min: 0, max: 100000 }, image('image', 'Picture', { size: 640 })] },
  { key: 'liveTv', group: 'Photos and videos', label: 'Live TV', kind: 'single', page: 'live-tv.html', help: 'Fill in the link and publish when a session starts. Clear it and publish again when it ends.', fields: [text('title', 'Programme name'), link('link', 'Streaming link')] },
  // People
  { key: 'committee', group: 'People', label: 'Managing Committee', kind: 'list', one: 'member', title: 'name', sub: 'role', image: 'photo', page: 'committee.html', help: 'The first office bearer is shown as the head of the branch. Names and roles only: no personal phone numbers or addresses on the website.',
    fields: person([{ name: 'group', label: 'Shown under', type: 'select', required: true, options: [['bearer', 'Office bearers'], ['sicasa', 'SICASA'], ['committee', 'Committee']] }, image('photo', 'Photo', { size: 720 }), bool('onHome', 'Show on the home page')]) },
  { key: 'chairperson', group: 'People', label: "Chairperson's message", kind: 'single', page: 'chairperson.html', fields: [text('name', 'Name', req), text('role', 'Role and term', req), image('photo', 'Photo', { size: 720 }), text('source', 'Where the message is from'), text('kick', 'Small line above the heading', { max: 60 }), area('intro', 'One line summary', { max: 300 }), page('letter', 'Message', req)] },
  { key: 'roll', group: 'People', label: 'Roll of Honour', kind: 'list', one: 'term', title: 'period', sub: 'chair', page: 'roll-of-honour.html', help: 'Newest first.', fields: [text('period', 'Term', req), text('chair', 'Chairman or Chairperson', req), text('secretary', 'Secretary')] },
  { key: 'sicasaTeam', group: 'People', label: 'SICASA committee', kind: 'list', one: 'student', title: 'name', sub: 'role', image: 'photo', page: 'sicasa.html#team', fields: [text('name', 'Name', req), text('role', 'Role', req), image('photo', 'Photo', { size: 720 })] },
  { key: 'sicasaChairman', group: 'People', label: "SICASA Chairman's message", kind: 'single', page: 'sicasa-message.html', fields: [text('name', 'Name', req), image('photo', 'Photo', { size: 720 }), page('message', 'Message', { help: 'While this is empty the page says the message is not published yet.' })] },
  // Students
  { key: 'fees', group: 'Students', label: 'Course fees', kind: 'single', page: 'itt.html', help: 'Used on the home page and on the course pages. The long text on a course page may mention the fee too, so check it after a change.', fields: [text('itt', 'ITT, rupees', { ...req, max: 10 }), text('ait', 'Advanced ITT, rupees', { ...req, max: 10 }), text('orientation', 'Orientation Course, rupees', { ...req, max: 10 }), text('gmcs', 'MCS, rupees', { ...req, max: 10 })] },
  { key: 'pItt', group: 'Students', label: 'ITT', kind: 'single', page: 'itt.html', fields: [page('text', 'Introduction', req), facts, { name: 'highlights', label: 'Highlights', type: 'lines', max: 600 }] },
  { key: 'pIttReg', group: 'Students', label: 'ITT registration', kind: 'single', page: 'itt-registration.html', fields: [page('text', 'Text', req), notice, facts, page('documents', 'Documents to submit')] },
  { key: 'pIttExam', group: 'Students', label: 'ITT module test and exam', kind: 'single', page: 'itt-module-test.html', fields: [notice, { name: 'schedule', label: 'Exam schedule', type: 'rows', add: 'Add an exam', columns: [text('date', 'Date', req), text('batch', 'Batch'), text('module', 'Module 2'), text('exam', 'Online exam'), text('marks', 'Marks')] }, { name: 'instructions', label: 'Instructions', type: 'lines', max: 400 }, { name: 'passing', label: 'Passing criteria', type: 'rows', add: 'Add a rule', columns: [text('label', 'What', req), text('value', 'Marks', req)] }, links('subjects', 'Study material')] },
  { key: 'pResults', group: 'Students', label: 'ITT results', kind: 'single', page: 'itt-results.html', help: 'This page shows student names and marks to everyone on the internet. Only publish results the branch has approved, and switch them off when they are no longer needed.',
    fields: [bool('show', 'Show these results on the website'), text('title', 'Batch', req), text('held', 'When it was held'), text('column', 'Marks column heading'), { name: 'passMark', label: 'Highlight marks from', type: 'number', min: 0, max: 1000 }, { name: 'rows', label: 'Results', type: 'rows', add: 'Add a student', paste: true, columns: [text('reg', 'Registration no.', { ...req, max: 30 }), text('name', 'Student name', req), { name: 'marks', label: 'Marks', type: 'number', min: 0, max: 1000, required: true }] }] },
  { key: 'pAit', group: 'Students', label: 'Advanced ITT', kind: 'single', page: 'advanced-itt.html', fields: [page('text', 'Introduction', req), facts, { name: 'highlights', label: 'Highlights', type: 'lines', max: 600 }, area('note', 'Note')] },
  { key: 'pAitReg', group: 'Students', label: 'Advanced ITT registration', kind: 'single', page: 'ait-registration.html', fields: [page('text', 'Text', req), notice, facts] },
  { key: 'pAitRetest', group: 'Students', label: 'Advanced ITT re-test', kind: 'single', page: 'ait-retest.html', fields: [page('text', 'Text', req), notice, facts] },
  { key: 'pOrientation', group: 'Students', label: 'Orientation Course', kind: 'single', page: 'orientation.html', fields: [facts, page('text', 'Text', req), link('pdf', 'Course details PDF', { pdf: true })] },
  { key: 'pGmcs', group: 'Students', label: 'MCS course', kind: 'single', page: 'mcs.html', fields: [facts, page('text', 'Text', req), links('forms', 'Application forms')] },
  { key: 'pSicasa', group: 'Students', label: 'About SICASA', kind: 'single', page: 'sicasa.html', fields: [page('text', 'Text', req), { name: 'activities', label: 'What SICASA organises', type: 'lines', max: 200 }] },
  // Members
  { key: 'pAbout', group: 'Members', label: 'About the branch', kind: 'single', page: 'about.html', fields: [{ name: 'story', label: 'Our story', type: 'rows', tall: true, add: 'Add a part', columns: [text('tag', 'Tag', { ...req, max: 30 }), text('title', 'Heading', req), area('text', 'Text', req)] }] },
  { key: 'pMdp', group: 'Members', label: 'Management Development (MDP)', kind: 'single', page: 'mdp.html', fields: [page('text', 'Text', req), note] },
  { key: 'pFnfe', group: 'Members', label: 'Finance for Non-Finance Executives', kind: 'single', page: 'fnfe.html', fields: [text('tag', 'Batch'), text('title', 'Heading', req), page('text', 'Text', req), facts, note, link('details', 'Course details link', { pdf: true }), link('register', 'Register link')] },
  { key: 'pCourses', group: 'Members', label: 'Member courses', kind: 'single', page: 'member-courses.html', fields: [links('certificate', 'Certificate courses'), links('postQualification', 'Post qualification courses')] },
  // Policies and contacts
  { key: 'pContacts', group: 'Policies and contacts', label: 'Branch contacts', kind: 'single', page: 'branch-contacts.html', help: 'Office numbers and department emails only. Several numbers or emails go in one box with a comma between them. Keep departments of one group together.',
    fields: [{ name: 'departments', label: 'Departments', type: 'rows', add: 'Add a department', columns: [text('group', 'Group', req), text('name', 'Department', req), text('detail', 'Details'), text('phones', 'Phones'), text('emails', 'Emails', { max: 300 })] }, area('note', 'Note under the list', { max: 300 }), links('forms', 'Application forms')] },
  { key: 'pPayment', group: 'Policies and contacts', label: 'E-payment terms', kind: 'single', page: 'payment-terms.html', fields: [page('text', 'Text', req)] },
  { key: 'pPrivacy', group: 'Policies and contacts', label: 'Privacy policy', kind: 'single', page: 'privacy-policy.html', fields: [page('text', 'Text', req)] },
  { key: 'pCancellation', group: 'Policies and contacts', label: 'Cancellation policy', kind: 'single', page: 'cancellation-policy.html', fields: [page('text', 'Text', req)] },
  { key: 'pRefund', group: 'Policies and contacts', label: 'Refund policy', kind: 'single', page: 'refund-policy.html', fields: [page('text', 'Text', req)] },
]

export const byKey = Object.fromEntries(SECTIONS.map((s) => [s.key, s]))

const LINK = /^(https?:\/\/[^\s"'<>\\]+|mailto:[^\s"'<>\\]+@[^\s"'<>\\]+|tel:\+?[\d-]+|#[\w-]*|[a-z0-9-]+\.html(#[\w-]*)?|(media|img)\/[\w./-]+)$/i
// An uploaded file: a random name, or a readable name with a random end (see uploads.js)
export const MEDIA_NAME = /^(?:[a-f0-9]{24}|[a-z0-9]+(?:-[a-z0-9]+)*-[a-f0-9]{8})\.(?:webp|pdf|pptx)$/
const IMAGE = /^(media\/(?:[a-f0-9]{24}|[a-z0-9]+(?:-[a-z0-9]+)*-[a-f0-9]{8})\.webp|img\/[\w./-]+\.(?:jpe?g|png|webp))$/
const EN = '\u2013'
const EM = '\u2014'

// House style: no long dashes anywhere. "10 (long dash) 12" becomes "10 to 12", any other becomes a plain hyphen.
export const noDash = (t) => t.replace(new RegExp(`(\\d)[ \\t]*[${EN}${EM}][ \\t]*(\\d)`, 'g'), '$1 to $2').replace(new RegExp(`[ \\t]*[${EN}${EM}][ \\t]*`, 'g'), ' - ')

function cleanText(v, multi) {
  let t = String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u2028\u2029\ufeff]/g, '')
  t = multi ? t.replace(/[ \t]+$/gm, '') : t.replace(/\s+/g, ' ')
  return noDash(t).trim()
}

const realDate = (v) => /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v

// Checks one field. Returns the clean value and adds any problem to errs.
function field(f, v, errs, path) {
  const bad = (m) => { errs[path] = m }
  const need = () => f.required && bad('Please fill this in.')
  switch (f.type) {
    case 'text':
    case 'area':
    case 'page': {
      const t = cleanText(v, f.type !== 'text')
      if (!t) need()
      else if (t.length > f.max) bad(`Too long: ${t.length} characters, the limit is ${f.max}.`)
      else if (f.type !== 'text') {
        for (const m of t.matchAll(/\[[^\]]+\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g)) if (!LINK.test(m[1])) bad(`This link does not look right: ${m[1].slice(0, 60)}`)
      }
      return t
    }
    case 'link': {
      let t = String(v ?? '').trim()
      if (/^www\./i.test(t)) t = `https://${t}`
      else if (/^[^\s@:/]+@[^\s@:/]+\.\w+$/.test(t)) t = `mailto:${t}`
      t = t.replaceAll(EN, '%E2%80%93').replaceAll(EM, '%E2%80%94')
      if (!t) need()
      else if (t.length > f.max || !LINK.test(t) || t.includes('..')) bad('Use a full web address starting with https://, an email address, or upload a PDF.')
      return t
    }
    case 'image': {
      if (!v?.src) { need(); return null }
      const im = { src: String(v.src), w: Math.round(Number(v.w)), h: Math.round(Number(v.h)) }
      if (!IMAGE.test(im.src) || im.src.includes('..') || !(im.w > 0 && im.w < 10000 && im.h > 0 && im.h < 10000)) { bad('Please upload the picture again.'); return null }
      return im
    }
    case 'date': {
      const t = String(v ?? '').trim()
      if (!t) need()
      else if (!realDate(t)) bad('Pick a date.')
      return t
    }
    case 'number': {
      if (v === '' || v === null || v === undefined) { need(); return f.required ? null : 0 }
      const n = Number(v)
      if (!Number.isFinite(n) || n < f.min || n > f.max) bad(`Enter a number from ${f.min} to ${f.max}.`)
      return n
    }
    case 'bool':
      return v === true
    case 'select':
      if (!f.options.some(([k]) => k === v)) bad('Choose one.')
      return String(v ?? '')
    case 'lines': {
      const out = (Array.isArray(v) ? v : []).slice(0, 200).map((x) => cleanText(x)).filter(Boolean)
      if (out.some((x) => x.length > f.max)) bad(`One of the lines is too long. The limit is ${f.max} characters.`)
      return out
    }
    case 'photos': {
      // The photos of a gallery album: each a picture and an optional description (alt text)
      const list = (Array.isArray(v) ? v : []).filter((x) => x?.image?.src)
      if (list.length > f.max) bad(`Too many photos for one album. The limit is ${f.max}.`)
      return list.slice(0, f.max).map((x, i) => ({ image: field({ type: 'image', required: true }, x.image, errs, `${path}.${i}.image`), alt: field({ type: 'text', max: 250 }, x.alt, errs, `${path}.${i}.alt`) }))
    }
    case 'rows': {
      const list = Array.isArray(v) ? v : []
      if (list.length > 2000) bad('Too many rows. The limit is 2,000.')
      return list.slice(0, 2000).map((r, i) => Object.fromEntries(f.columns.map((c) => [c.name, field(c, r?.[c.name], errs, `${path}.${i}.${c.name}`)])))
    }
  }
  throw new Error(`unknown field type ${f.type}`)
}

export function check(section, data) {
  const errs = {}
  const value = Object.fromEntries(section.fields.map((f) => [f.name, field(f, data?.[f.name], errs, f.name)]))
  if (section.kind === 'list') value.hidden = data?.hidden === true
  return { value, errs }
}

// Search details of one uploaded file. All optional. Keywords are kept as "a, b, c".
export const DETAILS = { title: 200, summary: 300, keywords: 200, alt: 250 }
export function checkDetails(data) {
  const errs = {}
  const value = {}
  for (const [k, max] of Object.entries(DETAILS)) {
    let t = cleanText(data?.[k])
    if (k === 'keywords') t = [...new Set(t.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean))].slice(0, 20).join(', ')
    if (t.length > max) errs[k] = `Too long: ${t.length} characters, the limit is ${max}.`
    value[k] = t
  }
  return { value, errs }
}
