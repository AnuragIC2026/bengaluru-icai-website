# Website admin

Where the branch updates the main website: notices, banners, newsletters, reports, gallery, media, videos, committee, messages, course pages, fees, results, policies and contacts.

It is separate from the event portal: its own logins, database, server user and address. Events are still added in the portal.

## How it works

1. Staff save changes here. They are drafts, and the public site does not change.
2. **Preview** builds a private copy to check.
3. **Publish** builds the whole site as plain pages into a new folder, then switches the live site to it in one step. If a build fails, the old pages stay up.
4. **Past versions** keeps the last 60 published versions. Any of them can be brought back.

The public site is still plain files. If the admin is down, the website keeps working.

Banners and notices can have a last day. They come off the site by themselves after it.

## Logins

- **Editor:** content and publishing
- **Admin:** the same, plus logins and the activity log

New logins get a temporary password, choose their own at the first login, and must set up an authenticator app on the live server. Five wrong tries lock a login for 15 minutes.

## Run it on your computer

Needs Node 22.13 or newer and Python 3.12 or newer.

```bash
cd admin
npm ci
npm run user -- add you@example.com "Your Name" admin
npm start
```

Open http://localhost:4100. `npm test` runs the tests.

## Demo for the client

The test site has a demo at `/admin-demo`: the real screens with sample data, running only in the visitor's browser. Nothing is saved and nothing is published. `demo/build.py` adds it in the GitHub Pages workflow. It is never part of the live server.

## Make something new editable

1. Describe it in `src/schema.js`
2. Add its starting content to `data/content.json`
3. Use it in `tools/build_website.py` or `tools/website_pages.py`

`data/content.json` is only the starting content. Once the admin is live, the real content is in its database on the server, and editing the file changes nothing there.

## Not editable here

Menu, page layout, the centres' addresses and maps, and the phone, email and social links in the header and footer. Those stay in the build files.
