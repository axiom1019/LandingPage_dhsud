# LandingPage_dhsud
This is created for the landing page project on DHSUD Region C

## DHSUD Region 10 landing page

A static page with no login. It links to each DHSUD Region 10 service, and each service handles its own sign-in.

- `index.html`: the whole page (HTML and CSS in one file, no build step).
- `assets/`: the seal, favicons, the self-hosted Public Sans font (`fonts/`, SIL Open Font License), and the office photos: `hero.webp` (the banner on this page), `entrance.webp` and `login-panel.webp` (for service login screens). The security guard is blurred where he appears.

## Design
The layout follows the standard Philippine government (GOVPH) website pattern: the agency masthead with the seal and Philippine Standard Time clock, a navy menu bar (Home, Services, About), a photo banner, the services list with a sidebar, and the GOVPH footer (Republic of the Philippines, About GOVPH, government links). Colours follow the DHSUD Document Routing design system (Government Navy `#1e3a8a`, slate neutrals, red for the region line and the menu rule). Type is Public Sans. Services are listed as a directory: a live service is one full-width link row, and a service that isn't live yet shows its status in words and no link. Checked at 1366 and 390 px with no sideways scrolling.
- `vercel.json`: clean URLs, security headers and image caching.

## Add or launch a service
Copy a `<li>` row in the services list in `index.html`. To launch one, change its `<div class="row is-off">` to `<a class="row" href="SERVICE URL">`, set the status to `class="status ok"` with the text `Available`, and copy the arrow icon from the Schedule Handler row.

## Posting announcements
Edit `announcements.json` (on GitHub: open the file, click the pencil, then commit). The Announcements box appears in the sidebar when the list has items and hides when it is `[]`. The newest five show, in the order listed. Example:

```json
[
  {
    "date": "2026-12-01",
    "title": "Schedule Handler maintenance on December 3",
    "text": "Bookings are paused from 12:00 to 1:00 PM.",
    "link": "https://example.gov.ph/notice",
    "linkText": "Read the memo"
  }
]
```

`date`, `text`, `link` and `linkText` are optional. Links must start with `https://`.

## Deploy on Vercel at dhsudr10.axiomaip.com
1. Push this folder to a new GitHub repository.
2. In Vercel: **Add New → Project**, import the repository. Framework preset: **Other**. No build command, output directory is the root.
3. In the project: **Settings → Domains**, add `dhsudr10.axiomaip.com`.
4. In Cloudflare (where axiomaip.com is managed): **DNS → Records → Add record**, type `CNAME`, name `dhsudr10`, target `cname.vercel-dns.com` (or the value Vercel shows), proxy status **DNS only**. HTTPS is issued automatically once DNS updates.
5. Every push to the main branch redeploys the page.

Note: Vercel's free Hobby plan is for personal, non-commercial use. Check with your approvers whether an official office page needs the Pro plan.

## Certificate verification forwarding (/v)
Every certificate QR code points to `https://dhsudr10.axiomaip.com/v/<code>`, so printed codes keep working if the app behind it moves. When the verify app is deployed, add this to `vercel.json` (with its deployment ID) and launch the "Verify a Certificate" row with `href="/v"`:

```json
"redirects": [
  { "source": "/v/:code", "destination": "https://script.google.com/macros/s/<VERIFY_DEPLOYMENT_ID>/exec?code=:code", "permanent": false },
  { "source": "/v", "destination": "https://script.google.com/macros/s/<VERIFY_DEPLOYMENT_ID>/exec", "permanent": false }
]
```

Keep the redirects temporary (not permanent), so browsers don't cache the old address after a move.

Staging (test) verify app is already forwarded at `/v-test/<code>`; test QR codes use that address (staff app Settings → QR address `https://dhsudr10.axiomaip.com/v-test/`). Production gets `/v/` when it is deployed.

## PACDO Kiosk (/kiosk)
`hris.html` and `schedule-handler.html` show the HRIS and the Schedule Handler (Apps Script) full screen at `https://dhsudr10.axiomaip.com/hris` and `/schedule-handler`, so the address stays short like `/kiosk`. Both apps allow this with `XFrameOptionsMode.ALLOWALL` in `doGet`. If a deployment ID changes, update `APP` in that page.

`kiosk.html` is the Walk-in Client E-Logbook form for the PACDO kiosk laptop, served at `https://dhsudr10.axiomaip.com/kiosk`. It is listed in the landing page services as "PACDO Kiosk".

It is hosted here, not inside Apps Script, because Google's Apps Script page frame does not grant camera permission, so a webcam can't open there. The page sends each visit to the existing Apps Script web app, which saves the photo and signature to Drive and adds a row to the "Responses" tab of the Walk-in Client E-Logbook sheet, in the same 16 columns as before.

- `kiosk-backend/Code.gs`: the Apps Script code (paste over `Code.gs` in the "Walk-in Client PACDO" script, then Deploy > Manage deployments > edit > New version; keep Execute as Me, access Anyone). Not deployed to Vercel (`.vercelignore`).
- Service and region lists: edit `SERVICES` and `REGIONS` near the top of the script in `kiosk.html`.
- The save address is `SAVE_URL` in `kiosk.html`.
- `vercel.json` gives `/kiosk` its own headers: camera allowed for this page only, and network calls only to Apps Script.

On the kiosk laptop, open the page in Chrome or Edge and click Allow when it asks for the camera. If there are two cameras, a picker appears under the photo and the choice is remembered.

Small-scale note: Apps Script suits one kiosk. For more kiosks or offices, move the backend to the office server.
