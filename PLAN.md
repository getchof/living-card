# The Living Card: plan (Tatweer Hackathon, Check-in 2)

**Live demo:** https://living-card-sable.vercel.app · sample producer: https://living-card-sable.vercel.app/p/sample-date-farm · dashboard: `/dashboard` (staff password shared with the judges privately)

## What we are building

**The Living Card** turns a one-time festival purchase into a lasting connection between a visitor and an Al Dhafra producer. It is part of a wider platform we call **Dhafra Connect**.

When a visitor buys from a local producer, they get a printed card with a QR code.

- **Scan the QR (connection):** the visitor sees the producer's page, products, live stock status, and an "Order again" button. The same card keeps working months later at home.
- **Point the camera at the card (AR experience):** the producer's meet-the-maker video plays on top of the card, with Arabic and English captions.
- **Ask a question (AI continuity):** an AI assistant answers about storage, use and products. It uses only information the producer has approved. If it doesn't know the answer, it hands the question to a person.

## For whom

- **Local producers in Al Dhafra** (dates, honey, crafts, food). They get a digital presence and repeat customers without needing technical skills.
- **Festival visitors and tourists.** They can learn the story behind what they bought, ask questions, and reorder after they go home.
- **Young people from Al Dhafra, as Community Connectors.** They register producers, record their videos, translate product information, and answer the questions the AI can't. This would create paid digital work for young people in the region.

## Key decisions

| Question | Decision | Why |
|---|---|---|
| Where is the QR? | On festival cards **and** product packaging | Same page; we track which one brings visitors back |
| How do customers reorder? | Inquiry + WhatsApp handover to the producer | No payment processing needed, and there are no simulated sales |
| How does the AI work? | One service, limited to each producer's approved facts | Prevents made-up answers; questions it can't answer go to a Connector |

## Status today (10 December)

A first version of the full flow is built and tested in a browser:

- A unique QR code per producer, a printable card, and scan tracking by source (card / packaging / AR)
- Producer profile and product catalogue in Arabic and English, with stock status
- The AI assistant (Google Gemini, with xAI Grok as backup), with product recommendations and voice input
- Human handover to a Community Connector. A Connector's answer can be added to the producer's approved facts, so the AI knows it next time.
- "Order again" inquiries that appear on the producer dashboard
- The AR overlay, using MindAR image tracking of the printed card (video and captions on the card)
- A staff dashboard with login, analytics (scans, unique and returning visitors), and video, subtitle and artwork upload

Screenshots are in [`docs/screenshots/`](docs/screenshots/).

## By 15 December (working core)

- [x] Deploy to a public HTTPS address so judges can scan real cards (Vercel + Neon Postgres + Vercel Blob)
- [x] Test the AI assistant end to end with the live API (Google Gemini)
- [x] Test AR on real phones with a printed card (iPhone, Honor Android)
- [x] Print the first set of Living Cards for the sample producer
- [x] Meet-the-maker video for the demo producer, clearly marked as a demo (animated sample with music, narration and AR/EN subtitles)

## By 19 December (final MVP)

- [ ] Fix whatever phone testing turns up (lighting, card material, video size)
- [ ] Polish the Arabic content and the subtitles
- [ ] Demo video of the full journey: register a producer → print the card → scan → AR video → AI answer → handover → reorder inquiry on the dashboard
- [ ] Final documentation and proof of testing

## Honesty note

Sample producer data in this repository is clearly marked as demo data. We will not present demo inquiries or stock as real sales.
