# The Living Card · Dhafra Connect

**Tatweer Hackathon Edition 2 · Track 2: Community · Al Dhafra**

> Every product has a story. Every story creates a connection. Every connection creates an opportunity.

**The Living Card** is a printed, Sadu-patterned card that comes with every purchase from an Al Dhafra producer. Scan it and the maker's page opens, with no app. Point the camera at it and the maker appears on the card. Months later, at home, the same card still lets you ask, order again, or send the maker to a friend. **Dhafra Connect** is the platform behind the cards: producers sell by talking instead of typing, and young **Community Connectors** and AI helpers keep the relationship going, with a person approving every step.

A QR + AR + AI community commerce platform for Al Dhafra producers.

| | |
|---|---|
| **Demo video (2 min 40 s)** | https://youtu.be/-vX_Znz-oMc (earlier versions: https://youtu.be/Llv9SbozbbY, and Milestone 3: https://youtu.be/2C1i080kH6A) |
| **Live demo** | https://living-card-sable.vercel.app |
| **Try it as a visitor** | https://living-card-sable.vercel.app/p/sample-date-farm (a Sadu weaver: `/p/sample-sadu-weaver`) |
| **Sign up as a producer** | https://living-card-sable.vercel.app/account?mode=signup&role=producer |
| **Staff dashboard** | `/login` (staff password shared with the judges privately) |
| **For the judges** | [JUDGES.md](JUDGES.md): how to try it, what is live and what is sample data, data flow, and where the new ideas are in the code |
| **User testing** | [TESTING.md](TESTING.md) · **Submission text:** [SUBMISSION.md](SUBMISSION.md) |

Every producer gets a Living Card. Visitors scan it at the festival, and the card comes to life: the producer's video plays on top of it in AR, with Arabic/English captions. Visitors can ask an AI assistant about the products and send an "order again" request. Months later, at home, the same card still works. Young **Community Connectors** register producers, record their videos, and answer the questions the AI can't.

## Changes since Milestone 3

Milestone 3 was submitted on 15 December. Everything below was added between 16 and 19 December, grouped by the problem it solves. Each part is live at https://living-card-sable.vercel.app.

**From our testers (15 December)**
- **Scanning tips** appear on the AR screen if the card isn't found within 7 seconds; one tester got stuck there on Android.
- A **"Meet the maker" card** in AR for producers who have no video yet, and a sample maker video with Arabic and English subtitles for the Sadu weaver.
- A clearer **Order now / Next harvest** choice when ordering.

**Getting the order to the buyer** (our biggest gap: buyers live hours away from Liwa)
- **🚚 Dhafra Run delivery:** when ordering, the buyer chooses *collect from the farm*, *pickup in Abu Dhabi, Dubai or Al Ain on the next Dhafra Run*, or *delivery arranged with the producer*. On a Dhafra Run, orders from Al Dhafra travel together once a week, driven by a Community Connector, so there is no courier fee per order. The dashboard's **Dhafra Run** list groups orders by day and city. *Built in the app; no run has been driven yet.*
- **💬 The order reaches the producer on WhatsApp:** after ordering, the main button sends the whole order (a short order code, product, quantity, total and how to get it) to the producer's WhatsApp, in the visitor's language. No bot or WhatsApp business account needed.
- **💬 Order on WhatsApp in one tap:** every product also has a WhatsApp button with the order already written.

**Less work for producers**
- **📱 Stock remote:** a private link and QR for each producer. On their phone they tap **In stock / Low / Finished** for each product, with no sign-in. A new link stops the old one.
- **📣 Share kit:** share the page on WhatsApp, copy the link, print an **A4 stall poster** with a big QR code and the products (`/poster/:slug`), or download a **picture for WhatsApp Status or Instagram**. Poster and Status scans are counted separately.

**Helping visitors find what they want**
- **🔎 Find a producer:** search by name or product, and filter by category (dates, honey, Sadu & crafts, food) and area.
- **Forgiving search:** small typos (`mnago`, `khals`), plurals, Arabic spelling variants (`التمور`) and English/Arabic words for the same thing (`dates` = `تمر` = `tamr`).
- **🙋 Ask for it:** when a search finds nothing, the visitor can say they want it and, with consent, be told when someone sells it. Producers see *"Visitors are asking for: camel cheese · 2 people"* (words and counts only); staff see the full list under Impact. It shows what visitors want that Al Dhafra doesn't sell yet.

**Visitors keep coming back**
- **🌐 Other language:** after Arabic and English, the visitor page and the assistant in any language, translated by AI, cached and labelled.
- **🎁 Gift a Living Card**, a **🧵 Sadu collection** on the visitor's account, and a live **"Ready now"** chip on the AR card with one-tap order links.

**For Community Connectors and organisers**
- **🤝 AI helpers** (harvest messenger, story helper, Connector's copilot, price check) that prepare while a person approves, with an activity log.
- **📈 Impact report:** returning visitors, orders from people who came back, by area and language.
- **Moderation:** staff can delete spam or test orders. The home page shows sample producers and producers who joined as two groups.

**Sustainability**
- A **costed model** in [section 7](#7-sustainability-who-pays-for-what-our-proposal-not-yet-tested-with-customers): card printing, Connector pay, hosting and the Dhafra Run, which breaks even at about 23 parcels. All figures are marked as estimates.

**Quality**
- **Tests:** from 78 to 116 automated tests, including access control, delivery choices, the private stock link and the search. **Docs:** this README, [JUDGES.md](JUDGES.md) and [TESTING.md](TESTING.md).

---

## 1. The problem: the connection ends at the stall

Al Dhafra's producers (date farmers, honey makers, Sadu weavers, home food makers) meet thousands of visitors at the festivals in Liwa, Madinat Zayed and the region's towns, and then lose them.

- A visitor buys a box of dates or a Sadu cushion, drives home, and has **no easy way to find that producer again**, ask how to store or care for it, or order more. The next purchase goes to a shop in the city.
- For producers, **sales are concentrated in a few festival weeks.**
- Online selling exists, but it assumes **typing, English, product photography, forms and someone answering chats all day.** That shuts out many of the producers with the best stories, including elderly artisans and People of Determination.
- A business card or an Instagram handle is easy to lose. Nothing **travels with the product** and brings the visitor back.

## 2. Who gains, and what they gain

| Who | What they gain |
|---|---|
| **Al Dhafra producers:** date farms, honey keepers, Sadu weavers, home food makers | Customers who come back after the festival; a page, a QR card and an assistant **without typing**; demand visible **before** the harvest |
| **Visitors and tourists** | The story behind what they bought, answers in **their language**, and one tap to order again from home |
| **Young people of Al Dhafra, as Community Connectors** | Paid digital work: registering producers, recording videos, answering the questions the AI can't, helped by AI helpers |
| **Festival organisers and the region** | An **impact report**: how many card holders came back and bought again, by area, after the festival |

## 3. How it works

### For visitors: the card keeps working after the trip

1. **Scan the QR** on the back of the card. The maker's page opens on any phone, no app: story, products with photos, prices and live stock, in **Arabic and English**, or **🌐 any other language**, translated by AI.
2. **Bring the card to life (AR).** Point the camera at the Sadu-pattern front, and the maker's video plays on the card, with captions. A live chip shows **what's ready today** ("Ready now: Khalas dates · 45 AED"), one tap to order it.
3. **Ask** by typing or speaking. The assistant answers only from facts the producer approved; anything else goes to a real person.
4. **Order, or reserve the next harvest.** The visitor chooses how to get it: collect from the farm, **pickup in Abu Dhabi, Dubai or Al Ain on the next Dhafra Run**, or delivery arranged with the producer. One tap then sends the whole order to the producer's WhatsApp. No payment is taken in the app. People who have ordered before see **Order again**.
5. **Find more:** the home page searches every producer, forgiving typos and Arabic or English words (`dates`, `تمر`, `tamr`). If nobody sells something, the visitor can **ask for it**, and producers see what is wanted.
6. **Keep it going:** **🎁 send the card as a gift** to a friend (a picture of the card, its QR code and a personal note), and **🧵 collect** each maker's unique Sadu pattern in *My Living Cards*.

### For producers: sell by talking

- **Speak & Snap:** take a photo and say *"Khalas from our farm in Liwa, one kilo box, 45 dirhams"* in Arabic or English. AI writes the listing in both languages, with a price suggestion from the price guide. The producer checks it before it goes live.
- **A 3-step checklist:** first product, story, card. **Make my card** builds the AR card in the browser in one click; print it at 100%.
- **Orders, reservations and questions** in one place, each with a one-tap WhatsApp reply in the visitor's language, and a **demand summary** before harvesting ("6 reserved by 3 people").
- **Stock remote:** a private link on their phone with **In stock / Low / Finished** for each product, with no sign-in.
- **Share kit:** share the page on WhatsApp, print an **A4 stall poster** with a big QR code, or post a **picture on WhatsApp Status**.
- **What visitors are asking for:** things people searched for that nobody sells yet, with how many asked.
- **Simple mode**, larger text, and Arabic or English throughout.

### AI helpers: they prepare, a person approves (dashboard → 🤝 Helpers)

Our AI helpers never act on their own. Each one prepares something and a person approves it; every approval is kept in an **activity log**.

| Helper | What it prepares |
|---|---|
| 🌾 **Harvest messenger** | When a reserved product is back in stock, a personal message for each person who reserved it, **in their language**, with a one-tap order link |
| 📖 **Story helper** | Five short spoken or typed answers become a **story, tagline and facts** in Arabic and English, checked before saving |
| 🤝 **Connector's copilot** | **Suggested answers** to visitors' questions from approved facts only; orders waiting more than a day; **pages to finish** (no story, video or card) for the next visit |
| 💰 **Price check** | A warning when a price is far below what other producers ask |

### Delivery: the Dhafra Run (dashboard → Orders → Dhafra Run)

Buyers live hours away from Liwa, and a courier per order from a remote town is expensive. On a **Dhafra Run**, the city-pickup orders of the week travel together: a Community Connector collects from the producers and drives one route to pickup points in Abu Dhabi, Dubai and Al Ain. The dashboard groups the orders by run day and city, so a run is only driven when it is full enough. *Built in the app; no run has been driven yet.*

### For organisers (dashboard → 📈 Impact, staff only)

Card scans, returning visitors, orders from people who came back, next-harvest reservations, gift scans, and breakdowns by area, scan source, language and helper actions, plus **what visitors want that nobody sells yet**. Printable as a PDF for partners.

## 4. What works today, and what's next

Everything in "Working today" runs on the live site.

| | Working today | Next |
|---|---|---|
| **Visitors** | QR page with no app; AR video on the card with captions and live "Ready now"; AI assistant in Arabic, English or any language; voice questions; search every producer (typos, Arabic and English words) and **ask for** what nobody sells; order with a delivery choice and send it to the producer's WhatsApp; next-harvest reservation; "Order again" for returning customers; gift a card; Sadu collection; account with orders and saved cards; read aloud, larger text, high contrast, sign-language video option | Real maker videos for every producer; testing on more Android phones and in festival lighting |
| **Producers** | Sign-up with a farm or shop name; Speak & Snap in Arabic/English; product editing; **stock remote** on the phone without sign-in; private price guide; AR card built in the browser; printable PNG/PDF card and **A4 stall poster**; share kit and Status picture; orders, reservations and questions with one-tap WhatsApp replies; what visitors are asking for; simple mode | A WhatsApp number producers can message directly |
| **Connectors & staff** | Staff dashboard for all producers; AI helpers (harvest messenger, story helper, copilot, price check) with an activity log; moderation (hide/show producers, delete spam orders); impact report | Individual Connector accounts; recruiting and paying the first Connectors |
| **Delivery & payment** | The buyer chooses farm pickup, **city pickup on the next Dhafra Run**, or delivery arranged with the producer; run orders are listed by day and city for the Connector who drives. Payment is settled directly between visitor and producer; the app never holds money | First real runs with a pickup-point partner in Abu Dhabi and Dubai |

## 5. Proof so far

**User testing (Milestone 3, 15 December 2026).** Three people outside our team, all students in Dubai, used the live app on their own devices (2 laptops, 1 Android phone) and answered a feedback form with check questions. Roles only; quotes shared with permission. Details in [TESTING.md](TESTING.md).

| Tester | Tried | Ease (1–5) | What they said |
|---|---|---|---|
| Student, laptop | The whole journey, including AR and Arabic | 5 | *"No, I didn't get stuck or feel unsure anywhere."* |
| Student, Android phone | Producer page, a question, card scanning | 3 | Stuck at the *"card scanning stage"*; improve *"speed"* |
| Student, laptop | Producer page and an order | not given | Thought answers would come by email; unsure what "reserve" means |

**What changed because of them:**
- **Scanning tips on the AR screen** appear if the card isn't found within 7 seconds: distance, light, printed card, hold still.
- A producer without a video now shows a clear **"Meet the maker" card in AR** instead of an empty panel, and the sample Sadu weaver got its own maker video.
- The order sheet now offers **"Order now / Next harvest"** side by side, to make reserving clearer.

**Numbers from the live site (17 December 2026, mostly testing and demo traffic):** 175 card scans, 41 visitors, 6 who came back, 2 orders, 6 producers (5 labelled sample, 1 who signed up on their own).

**Still to measure with real Al Dhafra producers:** how many card holders come back and reorder, and what that is worth to a producer.

## 6. What already exists, and how we're different

| Existing | What it does | What's missing for this problem |
|---|---|---|
| Instagram / WhatsApp Business | Free storefront and chat | The visitor must remember and follow the account; the producer types every listing and answers every message by hand |
| Online marketplaces | Sell to anyone in the UAE | English listings, photos, catalogue rules; no link to the visitor the producer met in person |
| A business card or flyer | Contact details | Easy to lose; no story, no stock, no way to ask or reorder |
| A plain QR code to a web page | Opens a page | No AR, no assistant, no reservations, no way for the producer to update it by talking |
| Courier apps | Deliver one parcel at a time | The producer still needs a shop and customers; one courier per order from a remote town costs more than a box of dates |

**Our difference:** the link **travels with the product** as a keepsake card; the maker **comes to life on it** in AR; producers sell **by voice**; visitors get answers **in any language**; AI helpers do the preparation while **a person approves every step**; and orders reach the city on a shared **Dhafra Run** driven by young Connectors. That creates paid work for them instead of replacing it.

## 7. Sustainability: who pays for what (our proposal, not yet tested with customers)

Producers never pay to join and we take **no commission on their sales**. The costs that do exist are paid by the people who gain from them: festival sponsors pay for what brings visitors back, and buyers pay for the trip their parcel makes.

**All figures below are our estimates for a pilot, not quotes.** We will replace them with real prices from printers, a pickup-point partner and the first Dhafra Runs.

| Cost | Estimate | Who pays |
|---|---|---|
| Printed Living Cards | 0.25–0.50 AED a card at 1,000+; about 500 cards a producer per festival | Festival or community sponsor |
| Stall poster (A4, colour) | 2–5 AED | Sponsor, or the producer prints it |
| Onboarding a producer (page, photos, video, card), by a Connector | 100 AED paid to the Connector | Sponsor |
| Hosting and AI | Free tiers today; about 75–150 AED a month for 50+ producers. One AI answer costs a fraction of a fils | Sponsor or a small monthly fee later |
| **One Dhafra Run** (Liwa → Abu Dhabi → Dubai and back, about 800 km) | Fuel about 200 AED + 250 AED for the Connector who drives = **about 450 AED** | Buyers, through a **20 AED fee per parcel** |

**What that means:**
- **A run breaks even at about 23 parcels.** It is only scheduled when enough orders are grouped. The dashboard's *Dhafra Run* list shows that number before anyone drives, and reservations show demand even earlier.
- **A sponsor package for 100 producers at one festival:** about 50,000 cards (12,500–25,000 AED), plus onboarding (10,000 AED), plus posters (about 500 AED), so **roughly 23,000–36,000 AED.** It pays for itself as a way to measure visitors coming back, through the Impact report.
- **Paid work for young people:** about 100 AED per producer onboarded and 250 AED per run driven, paid by the sponsor and by parcel fees, not by the producers.
- **Optional extras later:** professional video, packaging QR labels, card sets for hotels and corporate gifts.

The pilot should answer three questions: how many card holders come back, how many parcels a run really carries, and what a sponsor would pay for that.

## 8. The data the region gains

With consent and in aggregate only (the **Impact** report):
- how many visitors come back after the festival, and how many buy again;
- what is reserved before the harvest, by product and area;
- which languages visitors use, and where scans come from (festival card, packaging, gifts, shared links).

## 9. Growth path (plan)

1. **Pilot** with five real producers at the next Al Dhafra event; recruit and train the first Community Connectors.
2. **Real maker videos** and stories for every pilot producer, recorded by Connectors (the story helper drafts, the producer approves).
3. **The first real Dhafra Runs** from Liwa and Madinat Zayed, with pickup points in Abu Dhabi and Dubai.
4. The same card for **crafts, honey and food** across the region's festivals and markets.

## 10. Timeline

| Date | Goal | Status |
|---|---|---|
| 10 Dec | Plan, first working version, AR on a printed card | Done |
| 15 Dec | Milestone 3: working core tested by 3 people outside the team | Submitted |
| 16–18 Dec | Changes from testing (scanning tips, maker card, weaver video); Other language, gift a card, Sadu collection, live "Ready now", AI helpers, impact report | Done |
| 19 Dec | Search with typos and synonyms, Ask for it, Dhafra Run delivery, order to the producer's WhatsApp, stock remote, share kit and stall poster, costed model | Done |
| 19 Dec | Final submission | Submitted |
| 25–27 Dec | Demo days in Mezaira'a (if selected) | |

## 11. Risks and how we handle them

| Risk | Handling |
|---|---|
| AR is hard to scan in poor light or from a screen | Printed matte cards at 100%, scanning tips after 7 seconds, and the regular page is always one tap away |
| The AI says something wrong | It answers only from approved facts; unknown questions go to a person; AI translations are labelled; helpers never send or publish without a person's yes |
| The free AI service is busy | Backup models, then an offline mode that answers from approved facts or hands over to a person |
| Producers wary of a new channel | Free to start, orders continue on WhatsApp, and the app never holds money |
| Spam through the public order form | Rate limits, and staff can delete spam or test orders |
| A Dhafra Run doesn't fill up | It is only driven when enough orders are grouped (about 23 parcels to break even); otherwise orders wait for the next run or are arranged with the producer |
| A producer's stock link is shared by mistake | It only changes stock, never prices or contacts; a new link stops the old one at once |

## 12. Data and privacy

- Visitors can scan and order **without an account**. Contact details are given only to place an order or a reservation, and reservations need explicit consent.
- Passwords are stored **hashed** (scrypt with salt). A producer account can never see or change another producer's data; automated tests check this.
- Customer contacts are visible only to that producer and to staff. The impact report uses **counts only**.
- Sample producers on the live site are clearly marked "sample" or "demo". No real customer data is in this repository.

## AI in the product

| Where | What |
|---|---|
| Visitor assistant, Speak & Snap listings, Other language translation, AI helpers | Google Gemini (`gemini-3.5-flash-lite`, with `gemini-3.5-flash` and `gemini-3.1-flash-lite` as fallbacks), JSON output |
| Backup for the assistant | xAI Grok, then an offline keyword mode |
| AR | MindAR image tracking + A-Frame; the tracking file is built in the browser |
| Sample maker videos | Code-generated motion graphics; narration with Windows text-to-speech |

---

## Run it

```bash
npm install
cp .env.example .env      # set ADMIN_PASSWORD and GEMINI_API_KEY (and/or XAI_API_KEY)
npm start                 # http://localhost:3000
npm test                  # 116 automated tests, no API keys needed
```

| Page | URL | Who |
|---|---|---|
| Home: choose visitor or producer, or just browse | `/` | public |
| Sign in / sign up, then the visitor's cards, Sadu collection and orders | `/account` | public |
| Visitor page (what the QR opens) | `/p/sample-date-farm?src=card` | public |
| One-tap order link (opens the order sheet with a product chosen) | `/p/sample-date-farm?order=<productId>` | public |
| AR view (camera) | `/ar/sample-date-farm` | public, needs HTTPS on phones |
| Printable card (front + QR back) | `/card/sample-date-farm` | public |
| Producer dashboard | `/dashboard` → `/account` | producer accounts |
| Staff & Connector dashboard | `/login` → `/dashboard` | staff (shared password) |

The dashboard password is `ADMIN_PASSWORD`. Until you set it, the dev default is `dhafra-demo` and the server prints a warning.

`npm run reset-data` wipes all data and uploads. The next start reloads the sample producer from `data/seed.json`.

**Sample video.** The demo producer ships with a 30-second animated "meet the maker" video (`public/sample-media/sample-date-farm.mp4`) and English/Arabic subtitles. It is code-generated motion graphics, not real footage, and it is labelled "SAMPLE · DEMO VIDEO" on screen. It has original background music (oud-style melody, drone and darbuka, synthesised with Web Audio) and English narration made with Windows text-to-speech (`scripts/narration/`). To change it, edit `scripts/sample-video.html`, open it in Chrome, pick the narration files, and click **Record**. Real producers should upload their own video in the dashboard. The sample Sadu weaver has its own 39-second sample video (`public/sample-media/sample-sadu-weaver.mp4`), made the same way and labelled the same.

## Set up a producer (about 10 minutes, done by a Connector)

Producers can also do this themselves: the dashboard home shows a 3-step checklist (first product, story, card).

1. **Dashboard → + New producer.** Enter the name and WhatsApp number. Then follow the checklist.
2. **Products → Add a product** by speaking or typing. **My page → What the assistant may say:** write the approved facts (one per line). Or use **🤝 Helpers → Story interview**: answer five short questions and the story helper drafts the story and facts for you to check.
3. **My page → Your video / Your Living Card:**
   1. Upload the meet-the-maker video: an MP4, 30–60 s, landscape, up to 80 MB.
   2. Paste the subtitles (WebVTT) in English and Arabic (under *Subtitles and sign language*).
   3. Optionally upload a detailed photo as the card artwork. Otherwise the producer gets their own **Sadu-weave pattern**, generated uniquely from their name.
   4. Click **Make my card**. The browser draws the card front, compiles it into a MindAR tracking file (about 10–20 s), and saves both.
4. **Print my card.** Print at 100% scale, in colour, on matte card. Choose the *Festival card* or *Product packaging* QR. Both open the same page, but scans are counted separately.

## Decisions

| Question | Decision |
|---|---|
| Where's the QR? | **Cards, packaging and stall posters.** Same page, tracked separately with `?src=card` / `?src=pack` / `?src=poster` (and `ar`, `share`, `gift`, `status`). |
| How do people reorder? | **Inquiry + WhatsApp handover.** No payment is taken. The producer confirms price and delivery directly. |
| How does the AI work? | **One central service, scoped per producer.** It answers only from that producer's approved facts and catalogue. Anything else goes to the Connector inbox. |
| Which languages? | **Arabic and English are written by hand**; any other language is translated by AI on request, cached, and labelled as AI-translated. |
| What may AI helpers do on their own? | **Nothing.** They prepare; a person approves; every approval is logged. |

## Features

- **QR:** a unique code per producer (`/qr/:slug.svg`), scan-source tracking, and a printable card.
- **AR:** MindAR + A-Frame image tracking of the printed card front. The video is overlaid on the card with captions in the chosen language, plus a tap-for-sound button and an info panel with *Order again* / *Ask a question*. If the camera is blocked or unsupported, a fallback links to the regular page.
- **AR "Ready now":** a live chip on the card from the producer's current stock, rotating through what's available; one tap opens the order sheet with that product chosen.
- **AR scanning help:** if the card isn't found within 7 seconds, tips appear (distance, light, printed card, hold still). A producer without a video gets a "Meet the maker" card with their name and a link to their story.
- **AI:** Google Gemini (`gemini-3.5-flash-lite`, free tier available; change with `GEMINI_MODEL`) first, then xAI Grok as a backup, then offline keyword matching. Each step is tried only if the one before is missing or fails, and offline answers are labelled as such. Answers are structured JSON. The assistant only uses the producer's approved facts and recommends in-stock products. You can change the order with `AI_PROVIDERS` and the models with `GEMINI_MODEL` / `GROK_MODEL`.
- **Voice questions** through browser speech recognition, with typing as the fallback.
- **Human handover:** unanswered questions go to **Orders → Questions** on the dashboard. Answering one can add it to the producer's approved facts, so the AI knows it next time.
- **Bilingual:** Arabic/English everywhere, including the producer and staff dashboard, with full RTL.
- **🌐 Other language:** after Arabic and English, visitors pick one of 16 languages or type any other. The page and the assistant are translated by AI (`/api/translate`), cached for the next visitor, and marked "Translated by AI" with a way back to English or Arabic.
- **No account needed to scan or order.** After an order, visitors can create an account, and what they did as a guest (cards, orders, reservations) moves into it.
- **"Order again" for returning customers:** visitors who have ordered from a producer before (same browser, or same account on any device) see "Order again"; everyone else sees "Order".
- **🎁 Gift a Living Card:** a picture of the card with its QR code, the sender's name and a note, to send or download. Gift scans are counted as their own source.
- **🧵 My Sadu collection:** scanned cards are collected on the account page by their unique Sadu pattern, with a progress bar and levels.
- **Dashboard tabs:** Home (setup checklist, what needs attention, visitor numbers), Orders (orders, reservations and questions), Products, and My page; plus **🤝 Helpers**, and for staff **📈 Impact**. Staff see every producer.
- **🤝 AI helpers:** harvest messenger, story helper, Connector's copilot and price check. They prepare; a person approves; every approval goes to the activity log.
- **📈 Impact report (staff):** scans, returning visitors, orders from people who came back, reservations, gifts, areas, languages and helper actions; printable.
- **Moderation:** staff can hide or show a producer, and delete spam or test orders.
- **Abuse protection:** rate limits on the assistant (20/min/IP), inquiries, handovers, scans, translation, AI helpers and login.
- **Speak & Snap (inclusion):** producers who can't easily type, such as People of Determination and elderly artisans, take a photo and describe the product by voice in Arabic or English. Gemini writes a bilingual listing with category, size, a customer fact and a price suggestion from the price guide. A person reviews it before it's published. It also works offline, and understands Arabic digits and spoken sizes like "نص كيلو". Microphone problems are explained in plain words in both languages.
- **Simple mode** in the dashboard: larger text and buttons, optional panels hidden.
- **Accessible visitor page:** read aloud (Arabic/English), larger text, high contrast (always visible on the page), and an optional sign-language version of the maker video.
- **"Made by a Person of Determination" badge:** shown only when the producer opts in.
- **Reserve from the next harvest:** visitors leave a phone or email (with consent) and, optionally, how many they'd like from the next harvest or restock. No payment is taken. Producers see a demand summary ("4 reserved by 2 people") and a waiting list with ready-written WhatsApp/email messages in each visitor's language.
- **Reply on WhatsApp:** each order in the dashboard has a one-tap WhatsApp reply, pre-written in the visitor's language.
- **Private price guide:** each product is compared per kg (or per item) with other producers' prices in the same category. It's shown only when at least 2 others sell that category.
- **Home page groups:** sample producers and **producers who joined** on their own (with a "New" badge) are shown separately.
- **🔎 Search and filter:** by name or product, category and area. Forgiving: small typos, plurals, Arabic spelling variants and about 45 groups of English/Arabic words for the same thing ([public/search.js](public/search.js)).
- **🙋 Ask for it:** when nothing matches, visitors can ask for the product and, with consent, be told when someone sells it. Producers see words and counts; staff see contacts, with a ready message.
- **🚚 Dhafra Run:** farm pickup, city pickup on the next weekly run (Abu Dhabi, Dubai, Al Ain; the day is set with `RUN_WEEKDAY`, Friday by default), or delivery arranged with the producer. Each order gets a short code. Staff and producers see run orders by day and city.
- **💬 Order to WhatsApp:** after ordering, one tap sends the whole order to the producer's WhatsApp in the visitor's language; each product also has a WhatsApp order button.
- **📱 Stock remote:** `/stock/:key`, a private page per producer with In stock / Low / Finished buttons, no sign-in. The key is never in public data; a new key stops the old one.
- **📣 Share kit and stall poster:** share on WhatsApp, copy the link, an A4 poster (`/poster/:slug`) and a 1080 × 1920 Status picture. Poster and Status scans are their own sources.

## What has been tested

**Automated tests:** `npm test` starts the server on temporary data and runs 116 tests: access control (a producer account can't see or change another producer's data), logins, the order and reservation flows, delivery choices and Dhafra Run dates, the private stock link (owner only, never public, a new link stops the old one), Ask for it (producers see counts, never contacts), "Order again" for returning customers, deleting orders (staff only), the translation endpoint's input checks, who can see AI helpers, the activity log and the impact report, the offline assistant, and the search (typos, plurals, Arabic and English words). It needs no API keys.

Checked during development in headless Chrome (those scripts are not in this repository):

- Login and the redirect to the login page
- Saving subtitles
- AR target compile (in-browser) and upload
- The print card shows the tracked artwork
- The visitor page: AR button, chat, order, Arabic/RTL
- Video upload
- **AR tracking with a simulated camera showing the printed card:** `targetFound` fires, the video plays on the card, and captions show
- Other language (Hindi: page translated, question answered in Hindi), gift card (English and Arabic), Sadu collection, AR "Ready now" and scanning tips, AI helpers end to end (suggested answer, harvest message, story interview), impact report
- Search, Ask for it, the delivery choice, the WhatsApp hand-off, the Dhafra Run list, the stock remote and the stall poster (one A4 page), in English and Arabic at phone size
- Every page and dashboard tab opened in English and Arabic without errors

**AI:** Gemini answers on the live site, in English and Arabic. The free tier is sometimes busy; the app then answers offline from the approved facts, or hands the question to a person. The Grok backup has only been checked against a mock API. The server log shows which provider answered or why one failed.

**Phones:** AR was tested with a printed card on an iPhone and an Honor Android phone. Before the demo, test again under festival-like lighting.

**People:** three testers outside the team, see [TESTING.md](TESTING.md).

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
3. Tap **Bring the card to life**, point at the card front, and the video plays on the card with captions and a live "Ready now".
4. Ask *"How should I store these dates?"* The AI answers from the approved facts.
5. Ask something that isn't covered (*"Do you ship to Germany?"*). Send it to the team, and it appears under **Orders → Questions**. Answer it and tick *add to approved facts*, then ask again.
6. **Order** a product and choose **pickup in Dubai on the Dhafra Run**. The confirmation offers to send the order to the producer's WhatsApp. It appears under **Orders** and **Orders → Dhafra Run**. Create an account from the confirmation: the order is already there. Back on the page, the button now says **Order again**.
7. On the home page, search `datse` or `تمر` (typos and Arabic still find the dates), then `camel cheese`: nobody sells it, so tap **Ask for it**. It appears on producers' dashboards under *Visitors are asking for*.
8. **Products → Get my stock link:** open it on a phone and tap **Finished** on a product. The visitor page changes at once. **Home → Stall poster** shows the A4 poster.
9. Tap **🌐** and choose a language: the page and the assistant switch to it. Tap **🎁 Send as a gift** to make a gift card.
10. **🤝 Helpers:** suggest an answer to a waiting question, send a harvest message, or run the story interview. Each approval appears in the activity log.
11. The dashboard home shows scans by source and returning visitors; staff see the **📈 Impact** report.

All seed data is marked as sample/demo. Don't present demo inquiries as real sales.

## Project layout

```
server.js            Express app: pages, API, uploads, auth, analytics, helpers, impact (exported for Vercel)
lib/db.js            Data store: Postgres (DATABASE_URL) or local JSON file
lib/storage.js       Uploads: Vercel Blob (BLOB_READ_WRITE_TOKEN) or local disk
lib/assistant.js     Gemini / Grok assistant + offline fallback
lib/translate.js     Other language: AI translation of the visitor page, cached
lib/helpers.js       AI helpers: harvest messages, story drafts, suggested answers, task list
lib/listing.js       Speak & Snap listing drafts      lib/pricing.js   Private price guide
lib/run.js           Dhafra Run: next run date, pickup cities, order codes
lib/auth.js          Staff login cookie + rate limiter
public/p.*           Visitor page          public/ar.*        AR view
public/card.html     Printable card        public/cardart.js  Sadu card-front generator
public/poster.html   A4 stall poster       public/sharekit.js Status picture for sharing
public/stock.html    Stock remote          public/search.js   Forgiving search
public/dashboard.*   Dashboard             public/dash-i18n.js  Dashboard text
public/account.html  Sign-up, visitor account, Sadu collection   public/login.html  Staff sign-in
public/sample-media/ Sample product pictures and maker videos (demo)
data/seed.json       Sample producers (demo)
test/                Automated tests (npm test)
scripts/             Sample video generator and narration
```
