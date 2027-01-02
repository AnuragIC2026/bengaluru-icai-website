# Third party code for the newsletter book view

Served from our own server, so no page loads code from outside.

- `pdfjs-6.5.438`: pdf.js by Mozilla, Apache 2.0 licence (see LICENSE). From the npm package pdfjs-dist 6.5.438:
  `build/pdf.min.mjs` and `build/pdf.worker.min.mjs` (renamed to .js so every server sends them as JavaScript),
  `standard_fonts/` and `wasm/` (without the QuickJS scripting engine, which the book view never uses).
- `page-flip-2.0.7`: St.PageFlip by Oleg Litovski, MIT licence. From the npm package page-flip 2.0.7, `dist/js/page-flip.browser.js`.

To update: put the new version in a new folder with the version in its name, change the paths in `site/reader.js`, and test the book view.
