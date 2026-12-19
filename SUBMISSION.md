# The Living Card · Dhafra Connect

**Every product has a story. Every story creates a connection. Every connection creates an opportunity.**

A woven-pattern card that brings the maker to life, and helps Al Dhafra producers price, sell and be heard without typing.

| | |
|---|---|
| **Demo video (2 min 40 s)** | https://youtu.be/-vX_Znz-oMc |
| **Live demo** | https://living-card-sable.vercel.app |
| **Try it as a visitor** | https://living-card-sable.vercel.app/p/sample-date-farm |
| **Sign up as a visitor** | https://living-card-sable.vercel.app/account?mode=signup (or demo account `judge` / `dhafra2026`) |
| **Sign up as a producer** | https://living-card-sable.vercel.app/account?mode=signup&role=producer → your own producer dashboard |
| **Staff / Connector dashboard** | https://living-card-sable.vercel.app/login (staff password: given in our submission form) |
| **GitHub repository** | https://github.com/getchof/living-card |
| **Track** | Track 2: Community |
| **For the judges** | [JUDGES.md](JUDGES.md) · **User testing:** [TESTING.md](TESTING.md) |

## The problem

Al Dhafra's producers (date farmers, honey makers, Sadu weavers) meet thousands of visitors at the festival, and then lose them. A visitor buys a box of dates, goes home, and has no easy way to find that producer again, ask a question, or order more. For producers, sales are concentrated in a few festival weeks. Many of them, including elderly artisans and People of Determination, find it hard to sell online because the tools assume you can type, read complex forms and manage a website.

## Our solution

**The Living Card** is a printed card that comes with every purchase. It keeps the visitor connected to the producer long after the festival.

1. **Scan the QR (back of the card):** opens the producer's page with their story, products with photos, live stock status, and an **Order** button. No app is needed, and it still works months later from home.
2. **Bring the card to life with AR (front of the card):** point the camera at the card's Sadu-pattern artwork, and the producer's meet-the-maker video plays on the card, with Arabic and English captions. If the card leaves the camera, the video keeps playing in a small window.
3. **Ask and order again with AI:** an assistant answers questions about storage, use and products, using only information the producer has approved. Anything it doesn't know goes to a real person.
4. **Order and get it home:** the buyer chooses to collect from the farm, to pick it up in Abu Dhabi, Dubai or Al Ain on the next **Dhafra Run**, or delivery arranged with the producer. One tap sends the whole order to the producer's WhatsApp.

**Dhafra Connect** is the platform behind the cards. It brings in **young people from Al Dhafra as Community Connectors**. They register producers, record their videos, translate listings, and answer the questions the AI can't. This is designed to create paid digital work for local youth. The Connector role is built into the dashboard; recruiting the first Connectors is our next step.

## Not only for dates

The live site has a sample date farm and a sample **Sadu weaver** (https://living-card-sable.vercel.app/p/sample-sadu-weaver). The same card, page, assistant and harvest reservations work for crafts, honey or food.

## Built for inclusion

- **Speak & Snap:** a producer takes a photo and *describes the product by voice* in Arabic or English. AI writes a complete bilingual listing with name, description, category, size, a customer fact, and a fair price suggestion. A person checks it before publishing. Anyone who can talk about their product can sell it, without typing.
- **Simple mode:** bigger text and buttons and fewer options, for producers who are less comfortable with technology.
- **"Made by a Person of Determination" badge:** shown only if the producer chooses it.
- **An accessible visitor page:** read aloud in Arabic or English, larger text, high contrast, and an optional sign-language version of the maker video.

## Getting the order to the buyer

Buyers live hours away from Liwa, and a courier for every order from a remote town costs too much. **The Dhafra Run** groups the week's city-pickup orders: a Community Connector collects from the producers and drives one route to pickup points in Abu Dhabi, Dubai and Al Ain. The dashboard lists run orders by day and city, so a run is only driven when it is full enough (about 23 parcels at 20 AED to break even, by our estimate). This is built in the app; **no run has been driven yet**.

After ordering, the confirmation's main button **sends the order to the producer's WhatsApp**, with a short order code, the product, quantity, total and how the buyer will get it, in the buyer's language. The producer hears about the order straight away, without a bot or a WhatsApp business account.

## Less work for producers

- **Stock remote:** a private link on the producer's phone with **In stock / Low / Finished** for each product. No sign-in, no dashboard.
- **Share kit:** share the page on WhatsApp, print an **A4 stall poster** with a big QR code and the products, or post a **picture on WhatsApp Status**.
- **What visitors are asking for:** when a search finds nothing, visitors can **ask for it**. Producers see what is wanted and by how many people, which helps them decide what to make or grow.

## Finding the right producer

The home page searches every producer by name or product, forgiving typos and plurals and understanding English and Arabic words for the same thing (`dates`, `تمر`, `tamr`), with filters by category and area.

## Keeping the relationship alive

- **Reserve from the next harvest:** visitors leave a phone number or email, with consent, and optionally how many they'd like from the next harvest or restock. No payment is taken. The producer sees a **demand summary** before harvesting or weaving (for example "6 jars of date paste reserved by 3 people"), plus a waiting list with ready-written WhatsApp or email messages in each visitor's language. It is designed to turn a seasonal festival sale into a year-round relationship.
- **Reply on WhatsApp:** every order on the dashboard has a one-tap WhatsApp reply, already written in the visitor's language.
- **Returning-visitor tracking:** the dashboard shows scans by source (festival card, packaging, direct link, AR) and how many visitors come back.
- **A private price guide for producers:** each product is compared, per kg or per item, with the same category from other Dhafra Connect producers. It helps new producers price fairly. Visitors never see it, and it only appears when at least two other producers sell that category, so no single competitor's price is exposed.

## Accounts: try it yourself

- **As a visitor:** scan and order without an account. If you want to follow your orders, sign up with only a username and password (no email), and what you did as a guest moves into your account. Every card you scan is saved to **My Living Cards**, and **My account** shows your orders with their status ("Sent to producer" → "Producer contacted you" → "Completed") and your harvest waiting list.
- **As a producer:** sign up with your farm or shop name, and you land in your own dashboard with a 3-step checklist: first product, story, card. It shows only your products, orders, waiting list and stats. Add a product with Speak & Snap, then open your visitor page. New producers appear on the public homepage straight away.
- **Staff / Community Connectors** sign in at `/login` with the staff password (given in our submission form). They see all producers and can hide one from the public list if needed (moderation).

Passwords are stored hashed (scrypt with salt). A producer account can never see or change another producer's data; automated access tests in the repository check this (`npm test`).

## Demo journey (about 3 minutes)

1. Sign in at **/login** → **Products → + Add a product** → **Speak (Speak & Snap)**. Photograph a product, say *"Khalas from our farm in Liwa, one kilo box, 45 dirhams"*, and publish the bilingual listing.
2. **My page → Your Living Card → Print my card**, and hand it to a judge.
3. The judge **scans the QR**, sees the producer page, and taps **Bring the card to life**. The video plays on the card.
4. The judge asks *"How should I store these dates?"* The AI answers from the producer's approved facts.
5. The judge asks something the AI doesn't know. It goes to **Orders → Questions** on the dashboard, where a Connector answers and can add the answer to the producer's facts.
6. The judge **orders** a product with **pickup in Dubai on the Dhafra Run**, and sends it to the producer's WhatsApp from the confirmation. It appears under **Orders** and **Orders → Dhafra Run**. They create an account from the confirmation, and the order is already in it. On an out-of-stock product, **Reserve next harvest** → the visitor appears under Reservations.
7. On the home page, the judge searches `camel cheese` → nobody sells it → **Ask for it**. It shows up on producers' dashboards.

## How it works (technical)

- **Web app, no install:** Node.js + Express. Plain HTML/JS front end, in Arabic and English with full right-to-left support.
- **AR:** MindAR image tracking + A-Frame. The card artwork is a Sadu-weave pattern generated uniquely for each producer, which is easy for the camera to track. The tracking target is built in the browser with one click.
- **AI:** Google Gemini, with structured JSON output and grounding in each producer's approved facts. It falls back to backup models and then an offline mode, which hands over to a person when it has no good match.
- **Data and media:** Postgres (Neon) and Vercel Blob storage, hosted on Vercel.
- **Security:** dashboard login, rate limits on public endpoints, and staff-only access to customer contacts.

## What we tested

- 116 automated tests in the repository (`npm test`): access control between producers, logins, orders, delivery choices, reservations, the private stock link, Ask for it, the search and the offline assistant.
- Browser checks during development (headless Chrome, scripts not in the repository) covering login, listing products, AR target building, printing, the visitor page, chat, ordering, the Arabic layout, accessibility settings, Speak & Snap, and the waiting list.
- AR tracking with a simulated camera, plus real phones (iPhone and Android) with printed cards.
- AI answers and Speak & Snap drafts against the live Gemini API, in Arabic and English.

## Honest notes

- The producers on the live site are **sample data**, clearly marked "sample" or "demo". No real sales or customer data are shown.
- The meet-the-maker video for the sample producer is an **animated placeholder** with synthetic narration. Real producers upload their own.
- "Next harvest" messages are **prepared by the app and sent by a person** via WhatsApp or email. Automatic SMS would need a paid messaging service.
- Connectors and staff currently **share one staff password**, and no Connectors have been recruited yet. Individual Connector accounts are needed before a real pilot.
- The **Dhafra Run** is built in the app but **has not been driven yet**, and no pickup points are agreed. The costs in our model are estimates.
- The AI uses Google Gemini's free tier, which can be briefly busy. When it is, the app switches to backup models or an offline mode.

## Why not just Instagram or WhatsApp?

Producers can keep using both; orders already continue on WhatsApp. The Living Card adds what they don't offer:

- **The link travels with the product.** The visitor doesn't need to remember a name or follow an account.
- **No typing or content skills needed.** A producer can list a product by talking about it.
- **Questions get answered** in Arabic and English from approved facts, even when the producer is in the field.
- **Demand is visible before the harvest,** through reservations.

## How it could sustain itself

Our proposal, not yet tested with customers. Producers pay nothing and we take **no commission**; the people who gain pay:

- **Festival and community sponsors** pay for printed cards (about 0.25–0.50 AED each) and for Connectors to onboard producers (about 100 AED a producer). A package for 100 producers at one festival is roughly 23,000–36,000 AED, and the Impact report shows them how many visitors came back.
- **Buyers** pay about 20 AED a parcel on the Dhafra Run. A run costs about 450 AED (fuel and the Connector who drives), so it breaks even at about 23 parcels.
- **Hosting and AI** run on free tiers today, about 75–150 AED a month for 50+ producers.
- **Optional extras later:** professional video, packaging QR labels, and card sets for hotels and corporate gifts.

All figures are estimates; the full table is in the [README](README.md#7-sustainability-who-pays-for-what-our-proposal-not-yet-tested-with-customers). The pilot should answer three questions: how many card holders come back, how many parcels a run really carries, and what a sponsor would pay for that.

## What's next

Pilot with five real producers at the next Al Dhafra event, recruit and train the first Community Connectors, and drive the first Dhafra Runs from Liwa and Madinat Zayed to pickup points in Abu Dhabi and Dubai.
