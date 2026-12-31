# ICAI Bengaluru Branch (SIRC) main website

The new main website for **bangaloreicai.org**. Plain HTML pages with one CSS file and one small JavaScript file. The branch updates the content in a separate [website admin](admin/README.md), which builds the pages. The public address serves files only: there is nothing on it to log in to or run.

Built by IC Solutions. The event registration portal is a separate project: [bengaluru-icai-events-draft](https://github.com/AnuragIC2026/bengaluru-icai-events-draft).

## What is in it

38 pages covering every page of the reference site (icai-revamp.netlify.app):
- about the branch, Managing Committee, Roll of Honour, Chairperson's desk, media corner, gallery
- member and student events, MDP, FNFE, member courses
- SICASA, ITT and Advanced ITT (registration, results, certificate, module test, re-test), Orientation, MCS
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
site/                     built pages, plus site.css, site.js, images and fonts
admin/                    website admin: server, screens and tests
tools/build_website.py    builds the pages: shared parts, home page, settings
tools/website_pages.py    the inner pages
tools/seo.py              search titles, descriptions and structured data
tools/events_html.py      writes the event list into the pages
data/content.json         starting content for the admin, and what the test copy shows
data/events.json          fallback copy of the portal events
deploy/                   Nginx, systemd, backup and fail2ban files for the VPS
```

`site.css`, `site.js`, `img/` and `fonts/` in `site/` are edited by hand. The `.html` files, `config.js`, `events.js`, `js-on.js`, `robots.txt` and `sitemap.xml` are made by the build, so change the build files, not the output.

## Build

Needs Python 3.12 or newer, nothing else.

```bash
python3 tools/build_website.py
```

Settings, all optional. The defaults are for the live server:

| Setting | Default | What it does |
|---|---|---|
| `PORTAL_URL` | `https://event.bangaloreicai.org/` | where the Register buttons go |
| `QUERY_FORM` | `live` | `demo` for the test copy: the contact page form shows, but sends nothing. |
| `NEWSLETTER_FORM` | empty | `demo` shows the newsletter signup form. Leave it empty on the live site until the signup is connected to a mailing list (phase 2). |
| `PORTAL_API` | same as `PORTAL_URL` | where the live events list comes from. Empty means the fallback copy only |
| `PORTAL_ROUTER` | `browser` | `browser` for clean portal addresses (`/event/123`), `hash` for the GitHub Pages test portal (`/#/event/123`) |
| `SITE_URL` | `https://bangaloreicai.org` | used for canonical links and the sitemap |
| `INDEX` | `yes` | `no` keeps a test copy out of Google |
| `OLD_SITE` | `https://bangaloreicai.org` | where links to old pages and PDFs go |
| `SITE_CONTENT` | `data/content.json` | content file to build from. The admin passes its own |
| `SITE_OUT` | `site/` | folder to build into |

**The portal subdomain is not final yet.** If it ends up as `event.bangaloreicai.org`, change `PORTAL_URL` at the top of `tools/build_website.py` and in `/etc/bengaluru-icai-website.env`, and the `connect-src` address in `deploy/nginx/bangaloreicai.conf`. Then rebuild and restart the admin.

Commit the built `site/` folder after a change. On the VPS the admin runs this build itself.

## Old files (PDFs from the old site)

`deploy/old-files.txt` lists the 618 old files the site links to at their old addresses: Branch newsletters from January 2021, SICASA newsletters from April 2022, activity reports, ITT study material, a form, and 502 background materials (449 PDFs and 53 PowerPoint files, 2011 to 2025). All 618 are in the backup of the old site (a little over 1 GB in all).

**Checked on 30 Dec 2026, all 618 files** (`tools/check_old_files.py`): every PDF and PowerPoint was opened and looked through for scripts, launch actions, auto-run actions, hidden attachments, forms that send data, web code (PHP, script tags) inside or after the file, macros, ActiveX, programs inside, and files that are not what their name says. Results:
- No JavaScript, macros, ActiveX or programs in any file. No web code or backdoor code in any of them.
- One PDF (`2016.02.26_NBFC.pdf`) had 4 "launch" links that try to open another file (`SAC format -DNBS-Bengaluru-dtd-10Sept2015.pdf`). Not harmful by itself, but a launch action is how some PDF attacks work, so they are taken out. The cleaned copy, same 52 pages and text, is in `deploy/old-files-fixed/`; the copy step below uses it in place of the backup's file.
- Four PowerPoints carry embedded objects: two hold four PDFs between them (checked, clean) and two hold think-cell chart data. Eight have charts linked to the author's own Excel file (for example `C:\Users\...\Slide supportings.xlsx` or a SharePoint address). PowerPoint only asks "update links?" and the file is not on the reader's computer; nothing runs.
- Two PDFs were cut off during an old upload and do not open, on the old site either ("Forensic Audit", April 2011 and "SOX and Carbon Credits", June 2012). They are taken off the list.

ClamAV (virus signatures) could not run here because its update site was not reachable. Run it on the server after copying: it checks for known viruses, which the checks above do not.

The background materials list came from the old site's Background Materials page (713 entries). Left out: 148 ZIP files, and Word, Excel, old .ppt and other files, since the server only serves PDF and PowerPoint (.pptx) from the old folders. If the Branch wants any of those back, unpack or convert them to PDF and upload them through the admin. One old link pointed at the wrong folder (Article on FEMA, September 2011); it now points at the file's real place.

**Made smaller on 31 Dec 2026.** All 618 files went through `tools/optimize_files.py` (the same checks the admin uses for new uploads): 1,638 MB down to 1,305 MB, about 20% less, and 563 of the 565 PDFs now open page by page while they download. A PDF was only made smaller where every page still looks the same, the words match and the page count is equal; otherwise only the lossless step was used, or the file was left as it was. PowerPoint pictures were re-saved at high quality and only kept where that saved space. The cleaned NBFC file is the one in the set.

The compressed set is on the office computer in `D:\ICAI New` as 54 zip files, `old-files-01.zip` to `old-files-54.zip` (about 1.27 GB). One newsletter, `assets/uploads/newsletters/ca9b3824-719d-40b1-a09d-435c393067dd.pdf` (30.7 MB), could not be made smaller without a visible change and was too big to send, so copy it as it is from the backup: `D:\ICAI\2accab07-11e2-4cbb-9726-0dca01731861\bangaloreicai.org\httpdocs\assets\uploads\newsletters\`.

To put them on the VPS:
1. Upload the 54 zips and that one PDF into one folder on the VPS, for example `/root/old-upload`.
2. From the repo folder run `sudo sh tools/unpack_old_files.sh /root/old-upload`. It unpacks everything into `/var/lib/bengaluru-icai-website/old`, checks all 618 files against `deploy/old-files-compressed.sha256`, and sets the owner to `icaisite`. If any file is missing or damaged it stops and names it.
3. Scan it: `sudo clamscan -r -i /var/lib/bengaluru-icai-website/old`. The old hosting account had a backdoor, so don't skip the scan.
4. Delete `/root/old-upload`.

## Uploads are made smaller

Nothing large goes on the site as it was sent.

- **Pictures** uploaded in the admin are drawn again as WebP (quality 84) at most 1400 px wide (1600 for banners), from files of up to 15 MB.
- **PDFs** uploaded in the admin (up to 50 MB) go through `tools/optimize_files.py` before they are saved:
  1. qpdf packs the file tighter, without touching anything you can see, and makes it "fast web view", so the first page shows while the rest loads (the book view uses this).
  2. Ghostscript makes a second version with pictures at 200 dpi and high quality JPEG, without colour subsampling.
  3. The second version is used only if it is at least 10% smaller, has the same pages and the same words, and up to 7 pages drawn at 150 dpi look the same as the original (a test file with pictures cut to 110 dpi fails this check). Otherwise the first version is kept. The squeezing step never makes a file bigger.
- **PowerPoint (.pptx)** uploads (up to 50 MB, added 31 Dec 2026) are checked first by `tools/file_details.py check-pptx` and refused if they hold macros, ActiveX, an inserted object (another file or program inside), or a link that would run something or open a file on the reader's computer. A chart linked to the author's own Excel file is allowed (PowerPoint only asks "update links?"). Old .ppt and macro kinds (.pptm) are refused. Then pictures inside over 200 KB are saved again at high quality, kept only where smaller. Of the 53 old PowerPoints, 4 would be refused (inserted objects).
- The admin shows the size before and after. It runs one file at a time at low priority, and keeps the file as sent if the tools are missing or anything fails. `OPTIMIZE_FILES=no` in the env file turns the squeezing off.
- **Old files** from the old site went through the same script before upload (see above).
- Fixed 31 Dec 2026: the admin keeps uploads under names with no extension while it works on them, and the optimizer chose PDF or PowerPoint by extension, so admin PDFs were saved as sent. It now goes by the file's first bytes, and the test uses a file with no extension.

### Keeping harmful files out (31 Dec 2026)

No check can promise that nothing harmful ever gets through, so there are layers:

1. **Only three kinds of file.** Pictures (JPG, PNG, WebP), PDFs and PowerPoint (.pptx). Everything else is refused, SVG included (it can carry scripts). The file's first bytes decide, not its name.
2. **Pictures are rebuilt, not checked.** Sharp decodes the pixels and writes a new WebP. Nothing hidden in the original (scripts, PHP, extra data) survives, because none of the original bytes are kept.
3. **PDFs are opened and every object is looked at** (`tools/file_details.py check-pdf`, with pikepdf), including objects packed inside compressed object streams and dictionaries written inside other objects. Refused: JavaScript, XFA forms, Launch, SubmitForm, ImportData, GoToR and GoToE actions, media and 3D, links starting `javascript:`, `vbscript:` or `data:`, password protected and damaged files. Taken out automatically, with the pages untouched: attached files (Word often attaches a chart's Excel sheet) and links to files on someone's computer or network share (`file:///C:/Users/...`, `\\server\...`). Content Credentials (C2PA) records from Adobe and Canva stay: they are signed data, not code. If the checker cannot run, the PDF is refused (503): an unchecked PDF never reaches the website.
   - The quick text search that came before misses names inside compressed object streams; a test PDF with JavaScript packed that way got through it. The full check catches it, and the tests now use PDFs built that way.
4. **PowerPoints** are refused if they hold macros, ActiveX, inserted objects or links that run something (see above).
5. **Virus scan** with ClamAV when `CLAMSCAN` is set in the env file. It is off until it is installed. ClamAV knows known malware; the checks above stop the kinds of content that can run at all, known or new.
6. **Nothing uploaded is ever run.** Files are stored under new names with fixed types (`media/` sends only `.webp`, `.pdf` and `.pptx`, with `nosniff`), the server has no PHP, the admin runs as its own user under a locked down systemd unit, and Ghostscript runs in its safe mode.
7. **Only staff can upload**, with two-step login on the live server. The likeliest way in is a staff member uploading something they were sent by email, which is what the checks are for.

All 565 old PDFs pass the full check: none refused; 5 newsletters had something taken out (one an attached Excel 97 sheet from Word, checked with olevba: no macros; four had links to files on the author's own computer, one to a network share). The compressed set on `D:\ICAI New` (zips 41, 42, 46, 48 and 49) and `deploy/old-files-compressed.sha256` carry the cleaned copies. The earlier text search check of 30 Dec had missed these because of the object stream gap.

### Search details (optional, on every upload)

When a file is picked, the admin asks for search details. Every box can be left empty.

- **PDF and PowerPoint:** title, short summary, keywords and a file name. The title, summary and keywords are written into the file (PDF: document info and XMP, and the browser tab shows the title; PowerPoint: the document properties), by `tools/file_details.py write`, which needs pikepdf for PDFs. The summary is shown under the document's title on the Library pages, the notices (when the notice has no line of its own) and course page file lists, and goes into the page's structured data as a `DigitalDocument` with the same title and summary. Keywords are written into the file and the search box on the page finds them; they are left out of the structured data because they are not shown on the page.
- **Pictures:** what the picture shows (alt text), keywords and a file name. Alt text and keywords are written into the WebP as XMP. The alt text is used on the website wherever the page has no words of its own for the picture (a gallery photo's own caption box or a banner's "What the picture shows" box still win).
- **File name:** `gst-workshop-2026-1a2b3c4d.pdf` instead of random letters; made from the title when left empty, always with a random end so names never clash. Only plain a to z, 0 to 9 and hyphens.
- **Changing them later:** the Search details button next to an uploaded file. The website follows at the next Publish (the overview lists "Search details of files"). What was written into the file and its name stay as uploaded, because browsers keep uploaded files for 30 days: upload again to change those.
- Honest limits: Google gives keywords little or no weight; the visible title and summary matter more. A scanned PDF with no real text stays hard for Google and AI answer tools to read whatever details it has.

## Newsletter book view

`newsletter-reader?f=<pdf>&t=<title>` shows a PDF from this site as a book whose pages turn. It uses pdf.js and St.PageFlip, served from `site/vendor/` (licences and versions in `site/vendor/README.md`), so nothing loads from outside and the strict CSP stays as it is (pdf.js uses its plain JavaScript image decoders, no WebAssembly). Only PDFs under `assets/uploads/`, `images/icons/`, `downloads/` or `media/` on this website open; anything else shows a message. The server sends PDFs in parts (range requests), so a phone downloads only the pages it shows. The Read buttons on the newsletter, SICASA, annual and activity report pages and the home page newsletter slide open it; Download keeps the PDF.

## Gallery albums

Each gallery entry in the admin is an album: name, cover, a line about it and its photos (add many at once, each with what it shows). Every album gets its own page, `gallery-<name>.html`, which is in the sitemap with its photos. The 91 albums and 252 photos came from the old site's albums.

## Query form on the contact page

The one place where the public website accepts data. `admin/src/forms.js` is a small separate service (systemd unit `icai-website-forms`, port 4101) that:

- answers only `GET /api/query/start` and `POST /api/query`. Nginx lets nothing else through, and allows POST nowhere else.
- checks the query: a hidden trap field, a token so a form sent within 3 seconds of opening is refused, 5 queries an hour per connection, 200 a day in all, at most 2 links, and length limits
- saves it to its own database (`/var/lib/bengaluru-icai-queries/queries.db`), then emails it to `QUERY_TO` with the sender as Reply-To. Failed emails are retried every 10 minutes.
- deletes queries older than 12 months, as the form promises. No IP addresses are stored.

Staff see every query in the admin under **Queries**, reply by email and mark it answered, so nothing depends on the email alone. Only admins can delete a query.

Before launch: set `FORMS_KEY` and an SMTP account (a mailbox made for this) in `/etc/bengaluru-icai-forms.env`, and send a test query.

## Test copy on GitHub Pages

Every push to `main` builds a copy with `.github/workflows/pages.yml` and publishes it to the `gh-pages` branch. That copy links to the GitHub Pages test portal, uses the fallback events and is hidden from Google. In the repository settings, under Pages, set the source to the `gh-pages` branch.

## Put it live on the VPS

The VPS is set up by `deploy/setup-ubuntu.sh` in the portal repository (firewall, fail2ban, automatic updates, Nginx, Node 22). Choose the admin's address first and put it in `deploy/nginx/website-admin.conf` and the env file. `webadmin.bangaloreicai.org` is a placeholder. Point its DNS at the VPS.

```bash
# 1. Two users: one downloads the code, the other runs the admin and can only read it
sudo useradd --system --create-home --home-dir /var/lib/icaisitebuild --shell /bin/bash icaisitebuild
sudo useradd --system --home /var/lib/bengaluru-icai-website --shell /usr/sbin/nologin icaisite
sudo install -d -o icaisitebuild -g icaisitebuild -m 755 /var/www/bangaloreicai
sudo install -d -o icaisite -g icaisite -m 755 /var/lib/bengaluru-icai-website
# The query form runs as its own user. It shares only the queries folder with the admin
sudo groupadd --system icaiqueries
sudo useradd --system --no-create-home --home /var/lib/bengaluru-icai-queries --shell /usr/sbin/nologin -g icaiqueries icaiforms
sudo usermod -aG icaiqueries icaisite
sudo install -d -o icaiforms -g icaiqueries -m 2770 /var/lib/bengaluru-icai-queries

# 2. Code and settings
sudo -u icaisitebuild -H git clone https://github.com/AnuragIC2026/bengaluru-icai-website.git /var/www/bangaloreicai
cd /var/www/bangaloreicai/admin
sudo install -m 600 ../deploy/website-admin.env.example /etc/bengaluru-icai-website.env
sudo nano /etc/bengaluru-icai-website.env      # set DATA_KEY and ADMIN_URL
sudo install -m 600 ../deploy/website-forms.env.example /etc/bengaluru-icai-forms.env
sudo nano /etc/bengaluru-icai-forms.env        # set FORMS_KEY and the SMTP account

# 3. Packages, then start. This also builds the public site for the first time
#    (qpdf, ghostscript, poppler-utils and Pillow make uploaded PDFs smaller; see "Uploads are made smaller")
sudo apt install -y qpdf ghostscript poppler-utils python3-pil python3-pikepdf unzip
sudo cp ../deploy/systemd/icai-website-admin.service ../deploy/systemd/icai-website-forms.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable icai-website-admin icai-website-forms
sudo bash ../deploy/update-website.sh

# 4. First login (prints a temporary password)
sudo systemd-run --pipe --wait -q -p User=icaisite -p EnvironmentFile=/etc/bengaluru-icai-website.env -p WorkingDirectory=/var/www/bangaloreicai/admin \
  node --disable-warning=ExperimentalWarning src/cli.js add you@example.com "Your Name" admin

# 5. Certificates and Nginx
sudo certbot certonly --standalone -d bangaloreicai.org -d www.bangaloreicai.org --pre-hook 'systemctl stop nginx' --post-hook 'systemctl start nginx'
sudo certbot certonly --standalone -d webadmin.bangaloreicai.org --pre-hook 'systemctl stop nginx' --post-hook 'systemctl start nginx'
sudo cp ../deploy/nginx/bangaloreicai.conf ../deploy/nginx/website-admin.conf /etc/nginx/sites-available/
sudo ln -s /etc/nginx/sites-available/bangaloreicai.conf /etc/nginx/sites-available/website-admin.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

Then set up the nightly backup (`deploy/backup-website.sh`) and the login ban (`deploy/fail2ban/icai-website-admin.conf`). Each file says how.

Never run `npm` or `git pull` as root here. To update the design or code, run `sudo bash /var/www/bangaloreicai/deploy/update-website.sh`. It lists what changed on GitHub and asks before installing. The restart rebuilds the live pages from the content already published.

If the repository is private, give `icaisitebuild` a read only deploy key: make one with `sudo -u icaisitebuild -H ssh-keygen -t ed25519`, add the `.pub` file under Settings, Deploy keys (leave "Allow write access" off), and clone with the `git@github.com:` address.

On day one, check that nginx has the November 2026 fix: `dpkg -s nginx | grep Version` must show 1.24.0-2ubuntu7.20 or newer. Reboot when `/var/run/reboot-required` exists, or kernel fixes do not take effect.

The Nginx site only answers GET and HEAD, serves only the published pages and uploads, blocks scanner paths like `.env`, `.git` and `.php`, and sends strict security headers. Scripts can only come from this site, and only Google Maps may load inside a frame.

## Search engines

- **Old addresses:** `deploy/nginx/bangaloreicai.conf` sends every page in the old menu to its new page. When the new forms are ready, update the `$moved_for_now` list in that file.
- **One address per page:** `/about`, never `/about.html`.
- **Titles and descriptions:** `tools/seo.py`. Every page must be listed there.
- **Events:** the admin copies the portal's public list into the pages and rebuilds them when it changes (checked every 10 minutes).
- **Kept out of Google:** ITT results, because they show students' names and marks, and the SICASA Chairman's message while it is empty.

On launch day: add bangaloreicai.org to Google Search Console and Bing Webmaster Tools as a domain (DNS check), submit `https://bangaloreicai.org/sitemap.xml`, and watch the "Not found (404)" report for a month. Add any old address that shows up there to the Nginx list.

## Before the domain moves to the new server

70 links still point to the **old** bangaloreicai.org and break once the domain points to the new VPS: 28 files, 29 newsletter pages, 8 video albums, 4 forms (grievance, tax clinic, branch membership, career counselling) and 1 old event link.

- **Files and newsletters:** take the `assets/uploads`, `images/icons` and `downloads` folders from the backup of the old site, scan them, and copy the PDFs into `/var/lib/bengaluru-icai-website/old` with the same paths. The old links and Google results then keep working. The 29 newsletter pages need their PDF links set in the admin.
- **Video albums:** put the YouTube playlist links in the admin.
- **Forms:** need a new home (phase 2).

Do not keep the old site running on a subdomain: a backdoor was found on that hosting account in November 2026.

The job portal stays on the old server with its own agency. This site only links to it. Keep its DNS record when the domain moves.
