# ICAI Bengaluru Branch (SIRC) main website

The new main website for **bangaloreicai.org**. Plain HTML pages with one CSS file and one small JavaScript file. No framework, no CMS and no database, so there is nothing on the server for an attacker to log in to or run.

Built by IC Solutions. The event registration portal is a separate project: [bengaluru-icai-events-draft](https://github.com/AnuragIC2026/bengaluru-icai-events-draft).

## What is in it

38 pages covering every page of the reference site (icai-revamp.netlify.app):
- about the branch, Managing Committee, Roll of Honour, Chairperson's desk, media corner, gallery
- member and student events, MDP, FNFE, member courses
- SICASA, ITT and Advanced ITT (registration, results, certificate, module test, re-test), Orientation, GMCS
- newsletter and report libraries, ICAI Tube, Live TV
- the four payment policies, contact and branch contacts
- a 404 page for old links that no longer exist

The page text comes from the reference site, bangaloreicai.org and bengaluru.icai.org. Committee members' phone numbers and home addresses are left out on purpose. The contact and Live TV forms open the visitor's email app.

## Upcoming events come live from the portal

The home page, Members events and Students events show the portal's events. The browser asks the portal for its public events list (`/api/events`) when the page opens, so an event the branch adds in the portal admin shows here straight away, with no rebuild.

If the portal can't be reached, the pages show the copy in `data/events.json`, made when the site was last built. The portal only lets this site read that one list, without cookies, so this site can't see bookings or anything in the admin.

On the portal server, `.env` needs:

```
PUBLIC_EVENTS_ORIGINS=https://bangaloreicai.org,https://www.bangaloreicai.org
```

## Folders

```
site/                     what the server serves (built pages, site.css, site.js, images, fonts)
tools/build_website.py    builds the pages: shared parts, home page, settings
tools/website_pages.py    the inner pages
tools/website_content.json  page text
tools/itt_course.txt      ITT course text
data/events.json          fallback copy of the portal events
deploy/nginx/             Nginx site for the VPS
```

`site.css`, `site.js`, `img/` and `fonts/` in `site/` are edited by hand. The `.html` files, `config.js`, `events.js`, `js-on.js`, `robots.txt` and `sitemap.xml` are made by the build, so change the build files, not the output.

## Build

Needs Python 3.10 or newer, nothing else.

```bash
python3 tools/build_website.py
```

Settings, all optional. The defaults are for the live server:

| Setting | Default | What it does |
|---|---|---|
| `PORTAL_URL` | `https://events.bangaloreicai.org/` | where the Register buttons go |
| `PORTAL_API` | same as `PORTAL_URL` | where the live events list comes from. Empty means the fallback copy only |
| `PORTAL_ROUTER` | `browser` | `browser` for clean portal addresses (`/event/123`), `hash` for the GitHub Pages test portal (`/#/event/123`) |
| `SITE_URL` | `https://bangaloreicai.org` | used for canonical links and the sitemap |
| `INDEX` | `yes` | `no` keeps a test copy out of Google |

**The portal subdomain is not final yet.** If it ends up as `event.bangaloreicai.org`, change the default `PORTAL_URL` at the top of `tools/build_website.py` and the `connect-src` address in `deploy/nginx/bangaloreicai.conf`, then rebuild.

Commit the built `site/` folder. The VPS serves it straight from the repository, so it needs no Python.

## Test copy on GitHub Pages

Every push to `main` builds a copy with `.github/workflows/pages.yml` and publishes it to the `gh-pages` branch. That copy links to the GitHub Pages test portal, uses the fallback events and is hidden from Google. In the repository settings, under Pages, set the source to the `gh-pages` branch.

## Put it live on the VPS

The VPS is set up by `deploy/setup-ubuntu.sh` in the portal repository (firewall, fail2ban, automatic updates, Nginx). Then:

```bash
sudo git clone https://github.com/AnuragIC2026/bengaluru-icai-website.git /var/www/bangaloreicai
sudo chown -R root:root /var/www/bangaloreicai && sudo chmod -R a+rX,go-w /var/www/bangaloreicai
sudo certbot certonly --standalone -d bangaloreicai.org -d www.bangaloreicai.org --pre-hook 'systemctl stop nginx' --post-hook 'systemctl start nginx'
sudo cp /var/www/bangaloreicai/deploy/nginx/bangaloreicai.conf /etc/nginx/sites-available/
sudo ln -s /etc/nginx/sites-available/bangaloreicai.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

To update: `cd /var/www/bangaloreicai && sudo git pull`. Nothing to restart.

The Nginx site only answers GET and HEAD, serves nothing outside `site/`, blocks scanner paths like `.env`, `.git` and `.php`, and sends strict security headers. Scripts can only come from this site, and only Google Maps may load inside a frame.

## Before the domain moves to the new server

About 70 links still point to pages and PDFs on the **old** bangaloreicai.org: the grievance form, about 50 newsletters, the activity reports, the tax clinic and a few others. Once bangaloreicai.org points to the new VPS, those links break. Choose one before the switch:

1. Copy the PDFs and newsletters from the old server into `site/` and point the links at them, or
2. Keep the old site running on a subdomain such as `old.bangaloreicai.org` and change `OLD` at the top of `tools/build_website.py` to match.

The grievance form and the tax clinic are forms on the old site, so they need a new home either way.
