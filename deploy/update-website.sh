#!/usr/bin/env bash
# Installs or updates the website code, then restarts the admin. Run:  sudo bash /var/www/bangaloreicai/deploy/update-website.sh
#
# Who does what:
#   icaisitebuild  downloads the code and packages. Never runs as a service and has no sudo.
#   icaisite       runs the admin and can only read the code.
#   root           only sets file permissions and restarts the service.
# So a poisoned npm package cannot become root, read the settings file or touch the event portal.
set -euo pipefail
APP=/var/www/bangaloreicai
BUILD=icaisitebuild
as_build() { sudo -u "$BUILD" -H bash -c "cd '$APP' && $1"; }

as_build "git fetch --quiet origin main"
NEW=$(as_build "git rev-parse origin/main")
if [ "$(as_build 'git rev-parse HEAD')" != "$NEW" ]; then
  echo "Changes waiting on GitHub:"
  as_build "git --no-pager log --format='  %h  %an  %ad  %s' --date=short HEAD..$NEW && git --no-pager diff --stat HEAD $NEW | tail -15"
  # A stolen GitHub login could push bad code. This is the moment to notice it.
  read -r -p "Do you recognise all of these? Type yes to install: " OK
  [ "$OK" = yes ] || { echo "Nothing was changed."; exit 1; }
  as_build "git reset --hard --quiet $NEW"
fi

# Exactly what the lock file says, with install scripts off. Stops if a package has a known high risk hole.
as_build "cd admin && npm ci --omit=dev --ignore-scripts --no-fund && npm audit --omit=dev --audit-level=high"
chown -R "$BUILD:$BUILD" "$APP"
chmod -R a+rX,go-w "$APP"

systemctl restart icai-website-admin
systemctl restart icai-website-forms 2>/dev/null || true
sleep 5
curl -fsS -o /dev/null http://127.0.0.1:4100/ && echo "Website admin is up, and the live pages are rebuilt." || { echo "It did not start, see: journalctl -u icai-website-admin -n 50"; exit 1; }
curl -fsS -o /dev/null http://127.0.0.1:4101/api/query/start && echo "Query form is up." || echo "The query form did not answer, see: journalctl -u icai-website-forms -n 50"
if [ -f /var/lib/aide/aide.db ]; then aide --update --config=/etc/aide/aide.conf >/dev/null 2>&1 || true; cp /var/lib/aide/aide.db.new /var/lib/aide/aide.db; fi
