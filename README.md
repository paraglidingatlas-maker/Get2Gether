# Get2Gether – get2gether.no

The website (Norwegian + English). Every push to `main` goes live on https://get2gether.no by itself (`.github/workflows/deploy.yml`).

- `index.html`, `assets/site.css`, `assets/site.js` – the page. No build step. Raise the `?v=` number in index.html when the CSS or JS changes.
- `assets/` – the venue's own photos and films, used with permission, and self-hosted fonts (Libre Caslon Display, Schibsted Grotesk, OFL licence).
- The request form: `FORM_ON` in site.js is false until the PHP form is installed on the hosting. Until then visitors send their request by WhatsApp or e-mail.
- `skjema/datoer.php` – gives the website the booked and reserved dates for each hall (dates only, no names). The owners change them on `/eier/`.
- `assets/availability.json` – the old website's booked dates, turned into bookings once by `import_old()`.
- This repository's copy at https://paraglidingatlas-maker.github.io/Get2Gether/ is a review copy: `noindex` and `robots.txt` are removed only in the live build.
