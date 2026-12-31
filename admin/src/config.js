import path from 'node:path'
import { fileURLToPath } from 'node:url'

export function loadConfig(env = process.env) {
  const prod = env.NODE_ENV === 'production'
  const repo = path.resolve(env.SITE_REPO || fileURLToPath(new URL('../..', import.meta.url)))
  const cfg = {
    prod,
    repo,
    host: env.HOST || '127.0.0.1',
    port: Number(env.PORT || 4100),
    adminUrl: (env.ADMIN_URL || `http://localhost:${env.PORT || 4100}`).replace(/\/$/, ''),
    siteUrl: (env.SITE_URL || 'https://bangaloreicai.org').replace(/\/$/, ''),
    dataDir: path.resolve(env.DATA_DIR || path.join(repo, 'admin', 'data')),
    // Queries from the contact page, written by the form service (src/forms.js). Empty: no Queries screen.
    queriesDb: env.QUERIES_DB ?? path.join(path.resolve(env.DATA_DIR || path.join(repo, 'admin', 'data')), 'queries.db'),
    dataKey: env.DATA_KEY || (prod ? '' : 'local-testing-only'),
    require2fa: env.REQUIRE_2FA ? env.REQUIRE_2FA === 'yes' : prod,
    // The event list is copied into the pages at every build. An empty PORTAL_API switches that off.
    portalApi: (env.PORTAL_API ?? env.PORTAL_URL ?? 'https://event.bangaloreicai.org').replace(/\/$/, ''),
    clamscan: env.CLAMSCAN || '',
    // Uploaded PDFs and PowerPoints are made smaller by this script. OPTIMIZE_FILES=no keeps them exactly as sent.
    optimizer: env.OPTIMIZE_FILES === 'no' || env.OPTIMIZE_PDF === 'no' ? '' : path.join(repo, 'tools', 'optimize_files.py'),
    // Checks PowerPoints and writes search details into PDFs and PowerPoints
    fileTool: path.join(repo, 'tools', 'file_details.py'),
    sessionHours: 10,
    idleMinutes: 60,
    maxPdfMb: 50,
    maxPictureMb: 15,
    buildEnv: Object.fromEntries(['PORTAL_URL', 'PORTAL_API', 'PORTAL_ROUTER', 'SITE_URL', 'OLD_SITE', 'INDEX'].filter((k) => env[k] !== undefined).map((k) => [k, env[k]])),
  }
  if (prod) {
    if (cfg.dataKey.length < 32) throw new Error('Set DATA_KEY to a long random value (openssl rand -hex 32).')
    if (!cfg.adminUrl.startsWith('https://')) throw new Error('Set ADMIN_URL to the https address of the admin.')
  }
  return cfg
}
