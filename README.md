# LYMEC Tools

A buildless GitHub Pages site for LYMEC's in-house tools, hosted at
https://lymec.tommymonahan.ie.

- `/` — landing page and tool links.
- `/gender-watch/` — congress participation tracker with gender balance,
  first-time delegate counts, comments, undo, CSV export and light/dark themes.
- `/expenses/` — guided reimbursement form that combines expenses and supporting
  receipts into one downloadable PDF.

## Local preview

From this directory, run `python -m http.server 8080 --bind 127.0.0.1`, then open
http://127.0.0.1:8080/. Use HTTP rather than opening the HTML files directly:
Expenses fetches its local PDF font and logo.

## GitHub Pages

Publish the repository root from the `main` branch. No build, package installation,
application server or database is required. `CNAME` declares
`lymec.tommymonahan.ie`; the GitHub Pages custom domain and DNS must also be
configured. `.nojekyll` allows GitHub Pages to serve the static files directly.

Each app keeps its own CSS and JavaScript. Both reuse `assets/lymec-logo.webp`.
Expenses includes only the PDF libraries, font, licence notices and example PDF
used by the app. Source Word templates, unused PDFs, generated builds, local
servers, virtual environments and previous test outputs are excluded.

## Storage and privacy

Gender Watch saves its session in local browser storage and offers CSV export
for a separate backup. It does not use a server or write automatic disk backups.
Sessions saved on the previous personal-site domains remain on those domains;
they do not automatically transfer to this domain.

Expenses keeps answers and receipts in the current tab and processes them
locally. Download the completed PDF before closing or reloading the tab. Its
header's **All LYMEC tools** link leaves the app; the browser asks for confirmation
when a claim is unfinished. The Expenses logo returns to its start screen while
preserving answers.

To configure event suggestions, edit `expenses/events.js`. Manual event entry
remains available.

## Third-party assets

The LYMEC logo is reused from the existing apps. Expenses uses pdf-lib, fontkit
and Noto Sans; their licence notices are included in `expenses/vendor/`.
