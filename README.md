# Get2Gether – design sample

Design proposal for get2gether.no (Norwegian + English).

**This is a review copy, not the live website.**
- Photos are the venue's own (16 Aug 2026 shoot, plus stills from its event reels), used with the hosts' permission. File names start with the shot-list code (P, I, M, F).
- Text in [brackets] is still to be filled in.
- The booking form is a demo and sends nothing.
- Search engines are told not to index it (`noindex` + `robots.txt`). Remove both only when the real site launches.

## Viewing
Live at https://paraglidingatlas-maker.github.io/Get2Gether/ Add `?lang=en` to the address to open the English version directly.

## Structure
- `index.html` – the whole page (HTML, CSS and JS inline)
- `assets/` – photos, logo and self-hosted fonts (Cormorant Garamond, Jost – OFL licence)
- `tools/sync_calendar.py` + `.github/workflows/calendar.yml` – hourly job that writes the booked dates to `assets/availability.json` (dates only, no names)
- `.nojekyll` – tells GitHub Pages to serve the files as they are
