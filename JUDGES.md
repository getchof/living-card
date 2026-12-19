# For the judges: The Living Card · Dhafra Connect

Everything you need in one place: how to try it, what is live and what is sample data, how it works, how to run it, and where the new ideas are in the code.

| | |
|---|---|
| **Live app** | https://living-card-sable.vercel.app |
| **Demo video (2 min 40 s)** | https://youtu.be/-vX_Znz-oMc |
| **Visitor page** | https://living-card-sable.vercel.app/p/sample-date-farm |
| **AR (open on a phone, point at the card front)** | https://living-card-sable.vercel.app/ar/sample-sadu-weaver · printable card: https://living-card-sable.vercel.app/card/sample-sadu-weaver |
| **Staff dashboard** | https://living-card-sable.vercel.app/login (password in our submission form) |
| **Demo visitor account** | `judge` / `dhafra2026` |
| **User testing** | [TESTING.md](TESTING.md) |

## 1. Try it in 5 minutes

1. Open the **visitor page** on a phone. Tap **🌐** and pick a language (for example हिन्दी): the page and the assistant switch to it.
2. Tap **Ask a question**: *"How should I store the dates at home?"* The answer comes only from the producer's approved facts. Ask *"Do you ship to Germany?"*: the assistant offers to pass it to a person.
3. Tap **Order** on a product and choose **Pickup in the city** (the next Dhafra Run date is shown) or another way to get it. Enter any phone number and send. No payment is taken. The confirmation offers to **send the order to the producer's WhatsApp**, already written. Reload the page: the button now says **Order again**.
4. Open the **printable card** on a computer screen or print it, then open the **AR link** on a phone and point it at the card front: the maker's video plays on the card with captions, and a live **"Ready now"** chip shows what's in stock. If it doesn't find the card within 7 seconds, scanning tips appear. (Printed on matte paper works best; screens reflect.)
5. Tap **🎁 Send as a gift** on the visitor page to make a gift card with the QR code and a note.
6. On the **home page**, search with a typo or in Arabic (`datse`, `تمر`, `sado`): it still finds the right producers. Search `camel cheese`: nobody sells it, so you can tap **Ask for it**.
7. Open the **stall poster** at https://living-card-sable.vercel.app/poster/sample-date-farm (A4, ready to print).
8. Sign in to the **staff dashboard**: **Orders → Dhafra Run** (orders grouped by run day and city), **Products → Get my stock link** (one-tap stock on a phone, no sign-in), **🤝 Helpers** (harvest messages, suggested answers, story interview, price check, activity log) and **📈 Impact** (returning visitors, orders, areas, languages).

## 2. What is real, and what is sample or simulated

| Part | Status |
|---|---|
| The web app, database (Postgres), file storage, QR codes, AR tracking, accounts, orders, reservations, dashboards, Helpers, Impact | **Live** on Vercel, used by the links above |
| AI answers, Speak & Snap listings, Other language translations, suggested answers, story drafts | **Live**, Google Gemini (free tier). When it's busy, the app falls back to other models, then an offline mode that is labelled as offline |
| The 5 producers marked "sample" or "demo" (date farms, Sadu weaver), their products, prices and stock | **Sample data**, clearly labelled on every page. Not real businesses or sales |
| "mana_farm" on the home page | A **real sign-up** by a team member testing the producer flow, shown under "Producers who joined" |
| Maker videos of the sample date farm and the Sadu weaver | **Animated placeholders** with synthetic narration, labelled "SAMPLE · DEMO VIDEO" on screen |
| Orders and reservations on the live site | **Test orders** from our team and testers. No real sales |
| Live numbers in the README and Impact report | **Mostly testing and demo traffic** |
| User testing | **Real**: 3 people outside the team, 15 December, see [TESTING.md](TESTING.md) |
| Demo video | Recorded from the real app. **Simulated:** the AR camera was a picture of the real card (a computer has no phone camera), and in Speak & Snap the Arabic speech was typed in by a fake voice recogniser (the AI listing from it is real). Some clips are sped up, and test orders were made on a local copy so they don't reach the live site |
| Harvest messages, replies | **Prepared by the app, sent by a person** through WhatsApp or email. There is no automatic SMS |
| Community Connectors | The **role is built** into the dashboard (shared staff login, copilot, pages to finish). **No Connectors have been recruited yet** |
| Partnership with an Al Dhafra entity | **None.** We don't claim the partnership bonus |
| Search, Ask for it, stall poster, share kit, stock remote, order to the producer's WhatsApp | **Live** |
| Requests from Ask for it | Whatever testers asked for; **test data**, not market research yet |
| Delivery | **Built in the app, not yet run for real.** Buyers choose farm pickup, city pickup on the next Dhafra Run, or delivery arranged with the producer, and staff see run orders grouped by day and city. No run has been driven yet, and pickup points are not yet agreed |

## 3. How it works

### Data flow

```mermaid
flowchart LR
  subgraph Visitor["Visitor's phone (browser, no app)"]
    QR["Scan QR on the card back"] --> Page["Producer page /p/:slug"]
    Cam["Camera on the card front"] --> AR["AR view /ar/:slug<br/>(MindAR + A-Frame)"]
    Page --> Ask["Ask"]
    Page --> Order["Order / Next harvest"]
    Page --> Lang["🌐 Other language"]
    Page --> Gift["🎁 Gift card (drawn in the browser)"]
  end

  subgraph Server["Node.js + Express on Vercel (server.js)"]
    Scan["/api/scan<br/>visits, returning, ordered before?"]
    Assist["/api/assistant<br/>lib/assistant.js"]
    Tr["/api/translate<br/>lib/translate.js (cached)"]
    Inq["/api/inquiries, /api/subscriptions, /api/handovers"]
    Help["/api/helpers<br/>lib/helpers.js"]
    Imp["/api/impact"]
  end

  AI["Google Gemini<br/>(fallback: other models → Grok → offline)"]

  DB[("Postgres (Neon)<br/>one JSON table lc_records")]
  Blob[("Vercel Blob<br/>videos, photos, AR files")]

  Page --> Scan
  AR --> Scan
  Ask --> Assist --> AI
  Lang --> Tr --> AI
  Order --> Inq
  Scan --> DB
  Inq --> DB
  Tr --> DB

  subgraph Dash["Dashboard (producer / staff / Connector)"]
    Snap["Speak & Snap<br/>photo + voice → listing"]
    Card["Make my card<br/>(AR target compiled in the browser)"]
    Helpers["🤝 Helpers<br/>prepare → a person approves → log"]
    Impact["📈 Impact"]
  end

  Snap --> AI
  Card --> Blob
  Helpers --> Help --> AI
  Help --> DB
  Impact --> Imp --> DB
  AR --> Blob
  Inq -. "one-tap WhatsApp reply, sent by a person" .-> WA["Visitor's WhatsApp"]
```

### Data model

All records are JSON rows in one Postgres table, `lc_records (tbl, id, seq, data jsonb)` ([lib/db.js](lib/db.js)). Locally the same tables live in `data/db.json`. Logical tables:

| Table | What a row is | Key fields |
|---|---|---|
| `producers` | A maker | name/tagline/story (ar, en), location, whatsapp, approvedFacts[], videoUrl, subtitles, media (arFront, arMind, artwork), isSample, approved, stockKey (private, never sent to visitors) |
| `products` | A product | producerId, name/description (ar, en), price, size, category, availability (in_stock, low, out), image |
| `scans` | One visit from a card or link | producerId, visitorId (random id per browser), userId, src (card, pack, link, ar, share, gift, poster, status), isReturn |
| `inquiries` | An order or a general question to the producer | producerId, type, productId, quantity, contact, lang, status (new, contacted, closed), code, delivery (farm, pickup, arranged), city, runDate |
| `subscriptions` | A next-harvest reservation | producerId, productId, quantity, contact, consent, lang, status (waiting, notified) |
| `handovers` | A question the AI passed to a person | producerId, question, reply, status (open, answered) |
| `users` | Visitor or producer account | username, passwordHash (scrypt), role, savedProducerIds[] |
| `translations` | Cached AI translation of a page | language, texts |
| `agentlog` | An approved helper action | producerId, agent, action, by, at |
| `connectors` | Community Connector profile | name, area |
| `requests` | Something a visitor asked for that nobody sells | what, key, lang, contact (only with consent), status (noted, waiting, told) |

## 4. Technical notes

- **Stack:** Node.js 22+, Express 5, plain HTML/JavaScript modules (no build step), Postgres (Neon) or a local JSON file, Vercel Blob or local disk, hosted on Vercel.
- **Run it:**
  ```bash
  npm install
  cp .env.example .env      # GEMINI_API_KEY for AI; without it the app runs in offline mode
  npm start                 # http://localhost:3000, staff password "dhafra-demo" until ADMIN_PASSWORD is set
  npm test                  # 116 automated tests on temporary data, no API keys needed
  ```
- **AI chain:** each call tries Gemini models in order, then xAI Grok (assistant only), then an offline keyword mode. All AI output is structured JSON and checked before use ([lib/gemini.js](lib/gemini.js), [lib/assistant.js](lib/assistant.js)).
- **Security:** hashed passwords; a producer account can only read and change its own rows (`owns()` and `visible()` in [server.js](server.js)); customer contacts are visible only to that producer and staff; rate limits on every public endpoint; tests in [test/access.test.js](test/access.test.js).
- **AR:** the card front is the AR target. It is generated per producer, compiled into a MindAR `.mind` file **in the browser** with one click, and stored in Blob.
- **Languages:** every screen is in Arabic and English with right-to-left layout; other languages are AI-translated on request.

## 5. What is new, and where to see it in the code

| Idea | Why it's new | Where |
|---|---|---|
| **The card itself is the AR target, unique per maker** | Each producer's card front is a Sadu pattern generated from their name, so every card is different, easy for the camera to track, and the AR file is built in the browser in one click: no designer, no app | [public/cardart.js](public/cardart.js#L12) (`rng`), [public/cardart.js](public/cardart.js#L88) (`drawCardFront`), [public/dashboard.js](public/dashboard.js#L1012) (`compileImageTargets`) |
| **The card is alive: live stock on the AR card** | The AR view shows a "Ready now" chip from today's stock, one tap to order it | [public/ar.js](public/ar.js#L59) (`readyChip`) |
| **Grounded assistant with a human handover that teaches it** | Answers only from approved facts; unknown questions go to a person, and the person's answer can become an approved fact | [lib/assistant.js](lib/assistant.js#L52) (`systemPrompt`), [server.js](server.js#L814) (`handover → approved fact`) |
| **AI helpers that prepare, while a person approves** | Not autonomous agents: harvest messages in each buyer's language with one-tap order links, story interviews, suggested answers, price checks; every approval is logged | [lib/helpers.js](lib/helpers.js#L28) (`helperTasks`), [public/dashboard.js](public/dashboard.js#L506) (`helpersTab`) |
| **Sell by talking (Speak & Snap)** | A photo and one spoken sentence (Arabic or English) become a bilingual listing with a price suggestion | [lib/listing.js](lib/listing.js#L69) (`draftListing`), [public/dashboard.js](public/dashboard.js#L800) (`speakView`) |
| **The Dhafra Run instead of a courier per order** | Orders from remote Al Dhafra towns travel together once a week to city pickup points, driven by young Connectors; the dashboard groups them by day and city so a run is only driven when it is full enough | [lib/run.js](lib/run.js#L19) (`nextRun`), [public/dashboard.js](public/dashboard.js#L309) (`runView`) |
| **The order reaches the producer without a bot** | The visitor's confirmation sends the whole order, with a code and how to get it, to the producer's WhatsApp in the visitor's language: no WhatsApp business account or API | [public/p.js](public/p.js#L77) (`waSentLink`) |
| **Stock with one tap, no sign-in** | A private link per producer; three big buttons per product. The key never reaches visitors, and a new one stops the old one | [server.js](server.js#L621) (`/api/stock`), [public/stock.html](public/stock.html) |
| **Ask for it: demand nobody serves yet** | Searches that find nothing can become requests. Producers see what is wanted (words and counts only); organisers see gaps for new local businesses | [server.js](server.js#L562) (`/api/requests`), [public/dashboard.js](public/dashboard.js#L187) (`wantedCard`) |
| **Search that forgives** | Typos, plurals, Arabic spelling variants and English/Arabic words for the same thing, in the browser with no AI | [public/search.js](public/search.js#L140) (`score`) |
| **Private price guide** | Compares a producer's price per kg with other producers only when at least 2 others sell the category, so no one's price is exposed | [lib/pricing.js](lib/pricing.js#L91) (`priceGuide`) |
| **Any language, labelled as AI** | Arabic and English written by people; any other language translated by AI on request and cached for the next visitor | [lib/translate.js](lib/translate.js#L32) (`translate`) |
| **"Order again" only for returning customers** | The server checks past orders by browser or account | [server.js](server.js#L495) (`/api/scan`) |
| **Gift a Living Card** | The card, its QR code and a personal note drawn in the browser, so a friend becomes a new customer; gift scans counted separately | [public/p.js](public/p.js#L245) (`giftCanvas`) |
| **Sadu collection** | Each maker's unique pattern becomes a collectible on the visitor's account | [public/account.html](public/account.html#L224) (`collectionHtml`) |
| **Impact report for organisers** | Returning visitors and orders from people who came back, by area and language | [server.js](server.js#L891) (`/api/impact`), [public/dashboard.js](public/dashboard.js#L614) (`impactTab`) |

## 6. Evidence from real users

Three people outside the team (students in Dubai, 2 laptops and 1 Android phone) used the live app on 15 December and answered a form with check questions. One completed the whole journey including AR (5/5); one got stuck at card scanning on Android (3/5, asked for speed); one completed part of it. Because of them we added **scanning tips on the AR screen**, a **"Meet the maker" card** for producers without a video, a **maker video for the sample weaver**, and a clearer **Order now / Next harvest** choice. Details and quotes: [TESTING.md](TESTING.md).

## 7. Feasibility: who runs it, what it costs, who benefits

- **Who runs it:** Community Connectors (young people from Al Dhafra) register producers, record videos, answer questions and drive the Dhafra Runs, helped by the AI helpers; producers manage their own page by voice and their stock with one tap.
- **What it costs:** the live app runs on free tiers today (Vercel, Neon Postgres, Vercel Blob, Gemini); about 75–150 AED a month for 50+ producers. Printed cards cost about 0.25–0.50 AED each. A Dhafra Run costs about 450 AED and breaks even at about 23 parcels at 20 AED. A sponsor package for 100 producers at one festival is roughly 23,000–36,000 AED. All are estimates; see the [costed model in the README](README.md#7-sustainability-who-pays-for-what-our-proposal-not-yet-tested-with-customers).
- **Who pays:** producers pay nothing and we take no commission. Festival and community sponsors pay for cards and onboarding; buyers pay a parcel fee for the Dhafra Run.
- **Who benefits:** producers (repeat customers after the festival), visitors (answers and reorders from home, in their language), young Connectors (paid digital work), organisers (an impact report).

## 8. Changes since Milestone 3 (15 December)

See the [README](README.md#changes-since-milestone-3) for the list, and the commit history from 16 December onwards.
