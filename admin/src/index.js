import fs from 'node:fs'
import path from 'node:path'
import { loadConfig } from './config.js'
import { openDb } from './db.js'
import { createApp } from './app.js'

const cfg = loadConfig()
for (const d of ['', 'media', 'releases', 'previews', 'tmp']) fs.mkdirSync(path.join(cfg.dataDir, d), { recursive: true, mode: 0o755 })
const db = openDb(path.join(cfg.dataDir, 'site.db'))
const app = createApp(cfg, db)
await app.locals.start()
app.listen(cfg.port, cfg.host, () => console.log(`Website admin on ${cfg.adminUrl} (listening on ${cfg.host}:${cfg.port})`))
