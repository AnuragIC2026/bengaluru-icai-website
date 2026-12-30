// Builds the website from a copy of the content. Each published version gets its own folder, and "current"
// points at the live one. The switch is instant, and a failed build never touches the live site.
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)
const STATIC = ['site.css', 'site.js', 'reader.js', 'favicon.ico', 'img', 'fonts', 'vendor']

export function createPublisher(cfg) {
  const releases = path.join(cfg.dataDir, 'releases')
  const previews = path.join(cfg.dataDir, 'previews')
  const current = path.join(cfg.dataDir, 'current')
  let queue = Promise.resolve()
  // One build at a time, in order.
  const inTurn = (fn) => {
    const p = queue.then(fn)
    queue = p.catch(() => {})
    return p
  }

  // Keeps a copy of the portal's public event list. If the portal does not answer, the last copy stays.
  const events = path.join(cfg.dataDir, 'events.json')
  async function refreshEvents() {
    if (!cfg.portalApi) return false
    try {
      const r = await fetch(`${cfg.portalApi}/api/events`, { signal: AbortSignal.timeout(8000), redirect: 'error' })
      const text = await r.text()
      if (!r.ok || text.length > 3_000_000 || !Array.isArray(JSON.parse(text))) return false
      // Seat counts change all day and are not shown on this site.
      const next = JSON.stringify(JSON.parse(text).filter((x) => x && typeof x === 'object').map(({ id, title, startDate, endDate, startTime, endTime, venue, categories, cpeHours, status, closesAt }) => ({ id, title, startDate, endDate, startTime, endTime, venue, categories, cpeHours, status, closesAt })))
      if (next === (await fs.readFile(events, 'utf8').catch(() => ''))) return false
      await fs.writeFile(`${events}.new`, next)
      await fs.rename(`${events}.new`, events)
      return true
    } catch {
      return false
    }
  }

  async function build(out, content, extra = {}) {
    await fs.mkdir(out, { recursive: true, mode: 0o755 })
    const file = `${out}.json`
    try {
      await fs.writeFile(file, JSON.stringify(content), { mode: 0o600 })
      for (const s of STATIC) await fs.cp(path.join(cfg.repo, 'site', s), path.join(out, s), { recursive: true })
      const env = { PATH: process.env.PATH, LANG: 'C.UTF-8', PYTHONDONTWRITEBYTECODE: '1', ...cfg.buildEnv, SITE_CONTENT: file, SITE_OUT: out, ...((await fs.stat(events).catch(() => null)) ? { SITE_EVENTS: events } : {}), ...extra }
      await run('python3', [path.join(cfg.repo, 'tools', 'build_website.py')], { env, timeout: 60_000, maxBuffer: 4 * 2 ** 20 })
      for (const f of ['index.html', 'committee.html', '404.html']) if ((await fs.stat(path.join(out, f))).size < 1000) throw new Error(`${f} is too small`)
    } catch (e) {
      await fs.rm(out, { recursive: true, force: true })
      throw Object.assign(new Error('The website could not be built, so nothing changed. Please tell IC Solutions.'), { status: 500, cause: e })
    } finally {
      await fs.rm(file, { force: true })
    }
  }

  async function keepNewest(dir, n, except = '') {
    const names = (await fs.readdir(dir)).sort().reverse()
    for (const x of names.filter((x) => x !== except).slice(n)) await fs.rm(path.join(dir, x), { recursive: true, force: true })
  }

  const stamp = () => `${new Date().toISOString().replace(/\D/g, '').slice(0, 17)}-`
  return {
    previews,
    refreshEvents,
    publish: (content) => inTurn(async () => {
      const name = stamp() + crypto.randomBytes(3).toString('hex')
      await build(path.join(releases, name), content, { SITE_LASTMOD: path.join(cfg.dataDir, 'lastmod.json') })
      const tmp = `${current}.${name}`
      await fs.symlink(path.join('releases', name), tmp)
      await fs.rename(tmp, current)
      await keepNewest(releases, 4, name)
    }),
    // A preview has a secret address and is never indexed. Only the last few are kept.
    preview: (content) => inTurn(async () => {
      const name = stamp() + crypto.randomBytes(16).toString('hex')
      await build(path.join(previews, name), content, { INDEX: 'no' })
      await keepNewest(previews, 2, name)
      return name
    }),
    isLive: () => fs.stat(path.join(current, 'index.html')).then(() => true, () => false),
  }
}
