# The Living Card · Dhafra Connect

**Demo video (2 min):** https://youtu.be/2C1i080kH6A

**Live demo:** https://living-card-sable.vercel.app · sample producer: https://living-card-sable.vercel.app/p/sample-date-farm · staff dashboard: `/login` (staff password shared with the judges privately)

A QR + AR + AI community commerce platform for Al Dhafra producers.

Every producer gets a Living Card. Visitors scan it at the festival, and the card comes to life: the producer's video plays on top of it in AR, with Arabic/English captions. Visitors can ask an AI assistant about the products and send an "order again" request. Months later, at home, the same card still works. Young **Community Connectors** register producers, record their videos, and answer the questions the AI can't.

> Every product has a story. Every story creates a connection. Every connection creates an opportunity.

## Run it

```bash
npm install
cp .env.example .env      # set ADMIN_PASSWORD and GEMINI_API_KEY (and/or XAI_API_KEY)
npm start                 # http://localhost:3000
```

| Page | URL | Who |
|---|---|---|
| Home: choose visitor or producer, or just browse | `/` | public |
| Sign in / sign up, then the visitor's cards and orders | `/account` | public |
| Visitor page (what the QR opens) | `/p/sample-date-farm?src=card` | public |
| AR view (camera) | `/ar/sample-date-farm` | public, needs HTTPS on phones |
| Printable card (front + QR back) | `/card/sample-date-farm` | public |
| Producer dashboard | `/dashboard` → `/account` | producer accounts |
| Staff & Connector dashboard | `/login` → `/dashboard` | staff (shared password) |

The dashboard password is `ADMIN_PASSWORD`. Until you set it, the dev default is `dhafra-demo` and the server prints a warning.

`npm run reset-data` wipes all data and uploads. The next start reloads the sample producer from `data/seed.json`.

**Sample video.** The demo producer ships with a 30-second animated "meet the maker" video (`public/sample-media/sample-date-farm.mp4`) and English/Arabic subtitles. It is code-generated motion graphics, not real footage, and it is labelled "SAMPLE · DEMO VIDEO" on screen. It has original background music (oud-style melody, drone and darbuka, synthesised with Web Audio) and English narration made with Windows text-to-speech (`scripts/narration/`). To change it, edit `scripts/sample-video.html`, open it in Chrome, pick the narration files, and click **Record**. Real producers should upload their own video in the dashboard.

## Set up a producer (about 10 minutes, done by a Connector)

Producers can also do this themselves: the dashboard home shows a 3-step checklist (first product, story, card).

1. **Dashboard → + New producer.** Enter the name and WhatsApp number. Then follow the checklist.
2. **Products → Add a product** by speaking or typing. **My page → What the assistant may say:** write the approved facts (one per line).
3. **My page → Your video / Your Living Card:**
   1. Upload the meet-the-maker video: an MP4, 30–60 s, landscape, up to 80 MB.
   2. Paste the subtitles (WebVTT) in English and Arabic (under *Subtitles and sign language*).
   3. Optionally upload a detailed photo as the card artwork. Otherwise the producer gets their own **Sadu-weave pattern**, generated uniquely from their name.
   4. Click **Make my card**. The browser draws the card front, compiles it into a MindAR tracking file (about 10–20 s), and saves both.
4. **Print my card.** Print at 100% scale, in colour, on matte card. Choose the *Festival card* or *Product packaging* QR. Both open the same page, but scans are counted separately.

## Decisions

| Question | Decision |
|---|---|
| Where's the QR? | **Both cards and packaging.** Same page, tracked separately with `?src=card` / `?src=pack` (and `ar`). |
| How do people reorder? | **Inquiry + WhatsApp handover.** No payment is taken. The producer confirms price and delivery directly. |
| How does the AI work? | **One central service, scoped per producer.** It answers only from that producer's approved facts and catalogue. Anything else goes to the Connector inbox. |

## Features

- **QR:** a unique code per producer (`/qr/:slug.svg`), scan-source tracking, and a printable card.
- **AR:** MindAR + A-Frame image tracking of the printed card front. The video is overlaid on the card with captions in the chosen language, plus a tap-for-sound button and an info panel with *Order again* / *Ask a question*. If the camera is blocked or unsupported, a fallback links to the regular page.
- **AI:** Google Gemini (`gemini-3.5-flash-lite`, free tier available; change with `GEMINI_MODEL`) first, then xAI Grok as a backup, then offline keyword matching. Each step is tried only if the one before is missing or fails, and offline answers are labelled as such. Answers are structured JSON. The assistant only uses the producer's approved facts and recommends in-stock products. You can change the order with `AI_PROVIDERS` and the models with `GEMINI_MODEL` / `GROK_MODEL`.
- **Voice questions** through browser speech recognition, with typing as the fallback.
- **Human handover:** unanswered questions go to **Orders → Questions** on the dashboard. Answering one can add it to the producer's approved facts, so the AI knows it next time.
- **Bilingual:** Arabic/English everywhere, including the producer and staff dashboard, with full RTL.
- **No account needed to scan or order.** After an order, visitors can create an account, and what they did as a guest (cards, orders, reservations) moves into it.
- **Dashboard in four tabs:** Home (setup checklist, what needs attention, visitor numbers), Orders (orders, reservations and questions), Products, and My page. Staff see every producer.
- **Abuse protection:** rate limits on the assistant (20/min/IP), inquiries, handovers, scans and login.
- **Speak & Snap (inclusion):** producers who can't easily type, such as People of Determination and elderly artisans, take a photo and describe the product by voice in Arabic or English. Gemini writes a bilingual listing with category, size, a customer fact and a price suggestion from the price guide. A person reviews it before it's published. It also works offline, and understands Arabic digits and spoken sizes like "نص كيلو".
- **Simple mode** in the dashboard: larger text and buttons, optional panels hidden.
- **Accessible visitor page:** read aloud (Arabic/English), larger text, high contrast, and an optional sign-language version of the maker video.
- **"Made by a Person of Determination" badge:** shown only when the producer opts in.
- **Reserve from the next harvest:** visitors leave a phone or email (with consent) and, optionally, how many they'd like from the next harvest or restock. No payment is taken. Producers see a demand summary ("4 reserved by 2 people") and a waiting list with ready-written WhatsApp/email messages in each visitor's language.
- **Reply on WhatsApp:** each order in the dashboard has a one-tap WhatsApp reply, pre-written in the visitor's language.
- **Private price guide:** each product is compared per kg (or per item) with other producers' prices in the same category. It's shown only when at least 2 others sell that category.

## What has been tested

**Automated tests:** `npm test` starts the server on temporary data and checks access control (a producer account can't see or change another producer's data), logins, the order and reservation flows, and the offline assistant. It needs no API keys.

Checked during development in headless Chrome (those scripts are not in this repository):

- Login and the redirect to the login page
- Saving subtitles
- AR target compile (in-browser) and upload
- The print card shows the tracked artwork
- The visitor page: AR button, chat, order, Arabic/RTL
- Video upload
- **AR tracking with a simulated camera showing the printed card:** `targetFound` fires, the video plays on the card, and captions show

**AI:** Gemini answers on the live site, in English and Arabic. The free tier is sometimes busy; the app then answers offline from the approved facts, or hands the question to a person. The Grok backup has only been checked against a mock API. The server log shows which provider answered or why one failed.

**Phones:** AR was tested with a printed card on an iPhone and an Honor Android phone. Before the demo, test again under festival-like lighting.

## Deploy

The app picks its storage from environment variables:

| Variable present | Data | Uploads |
|---|---|---|
| neither | `data/db.json` on disk | `data/uploads/` on disk |
| `DATABASE_URL` | Postgres (Neon) | |
| `BLOB_READ_WRITE_TOKEN` | | Vercel Blob (browser uploads directly) |

### Vercel (recommended)

1. **vercel.com → Add New → Project →** import the GitHub repo `living-card`. Keep the defaults and deploy.
2. **Storage tab → Create → Neon (Postgres)** and connect it to the project. This adds `DATABASE_URL`.
3. **Storage tab → Create → Blob**, connect it, and tick the option to add a **read-write token**. This adds `BLOB_READ_WRITE_TOKEN`.
4. **Settings → Environment Variables:** add `ADMIN_PASSWORD` (required: login is disabled without it), `GEMINI_API_KEY`, optionally `XAI_API_KEY`, and `PUBLIC_BASE_URL` = your `https://<project>.vercel.app` URL.
5. **Deployments → Redeploy** so the new variables take effect.
6. Open `/api/health`. It should say `"db":"postgres"` and `"uploads":"vercel-blob"`. The sample producer is created automatically on first use.

Notes:
- Database and Blob are on Vercel/Neon free plans. Free Neon pauses after 5 minutes idle, so the first request after a pause takes a second longer.
- Artwork and AR files are limited to 4 MB on Vercel (they are passed through the app); videos up to 80 MB go straight to Blob.
- After deploying, test AR once on a phone with an uploaded video. The video is loaded from Blob storage, and AR needs Blob to allow cross-origin loading.

### Other options

- **Docker / Railway / VPS:** use the `Dockerfile` and mount a volume at `/var/data`.
- **Quick demo from a laptop:** `npm start`, then `ngrok http 3000`. Set `PUBLIC_BASE_URL` to the ngrok https URL and restart.

**Print the cards only after `PUBLIC_BASE_URL` is final**, because the QR code contains that URL.

## Demo script (judges)

1. Dashboard → register a producer, or use the sample. Show the approved facts and the AR build.
2. Hand a judge the printed card. They scan the QR and land on the producer page.
3. Tap **Bring the card to life**, point at the card front, and the video plays on the card with captions.
4. Ask *"How should I store these dates?"* The AI answers from the approved facts.
5. Ask something that isn't covered (*"Do you ship to Germany?"*). Send it to the team, and it appears under **Orders → Questions**. Answer it and tick *add to approved facts*, then ask again.
6. **Order** a product. It appears under **Orders**. Then create an account from the confirmation: the order is already there.
7. The dashboard home shows scans by source and returning visitors.

All seed data is marked as sample/demo. Don't present demo inquiries as real sales.

## Project layout

```
server.js            Express app: pages, API, uploads, auth, analytics (exported for Vercel)
lib/db.js            Data store: Postgres (DATABASE_URL) or local JSON file
lib/storage.js       Uploads: Vercel Blob (BLOB_READ_WRITE_TOKEN) or local disk
lib/assistant.js     Gemini / Grok assistant + offline fallback
lib/auth.js          Staff login cookie + rate limiter
public/p.*           Visitor page          public/ar.*        AR view
public/card.html     Printable card        public/cardart.js  Sadu card-front generator
public/dashboard.*   Dashboard             public/dash-i18n.js  Dashboard text
public/account.html  Sign-up, visitor account   public/login.html  Staff sign-in
data/seed.json       Sample producer (demo)
```
