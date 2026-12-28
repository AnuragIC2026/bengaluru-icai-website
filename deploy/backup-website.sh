#!/usr/bin/env bash
# Nightly backup of the website admin: database, uploads and contact page queries. Keeps 14 nights.
# Install: cp to /usr/local/sbin/icai-website-backup, chmod 700, then add to root's crontab:
#   40 2 * * * /usr/local/sbin/icai-website-backup
# Copy the result off the server too: a backup on the same VPS dies with the VPS.
set -euo pipefail
umask 077
DATA=/var/lib/bengaluru-icai-website
OUT=/var/backups/icai-website/$(date +%Y-%m-%d_%H%M)
mkdir -p "$OUT"
# Safe copy while the admin is running
node --disable-warning=ExperimentalWarning -e "const { DatabaseSync } = require('node:sqlite'); new DatabaseSync(process.argv[1], { readOnly: true }).prepare('VACUUM INTO ?').run(process.argv[2])" "$DATA/site.db" "$OUT/site.db"
tar -C "$DATA" -czf "$OUT/media.tar.gz" media
# Queries from the contact page (personal data: the backup folder is root only)
Q=/var/lib/bengaluru-icai-queries/queries.db
[ -f "$Q" ] && node --disable-warning=ExperimentalWarning -e "const { DatabaseSync } = require('node:sqlite'); new DatabaseSync(process.argv[1], { readOnly: true }).prepare('VACUUM INTO ?').run(process.argv[2])" "$Q" "$OUT/queries.db"
find /var/backups/icai-website -mindepth 1 -maxdepth 1 -type d -mtime +14 -exec rm -rf {} +
echo "backup ok: $OUT"
