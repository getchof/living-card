# Milestone 3: working core and user testing

**Demo video at Milestone 3 (2 min):** https://youtu.be/2C1i080kH6A (current: https://youtu.be/Llv9SbozbbY) · **Live demo:** https://living-card-sable.vercel.app · **Sample producer page:** https://living-card-sable.vercel.app/p/sample-date-farm

## What our working core does today

A visitor who buys from an Al Dhafra producer gets a printed **Living Card**. With it, the visitor can:

1. **Scan the QR code** → the producer's page opens on any phone, with no app needed. It shows their story, products with photos, prices and live stock, in Arabic and English.
2. **Bring the card to life (AR)** → point the camera at the front of the card, and the producer's meet-the-maker video plays on top of it, with Arabic and English captions.
3. **Ask a question** → an AI assistant answers about storage, use and products, using only facts the producer has approved. Questions it can't answer go to a human Community Connector.
4. **Order, or reserve the next harvest** → the order reaches the producer's dashboard, with a one-tap WhatsApp reply. No payment is taken in the app. Visitors who have ordered before see **Order again**.

On the producer side, **Speak & Snap** lets a producer photograph a product and describe it by voice. The AI writes a bilingual listing, which a person checks before publishing.

All of this runs live at the link above. The producers shown are **sample data, clearly marked "demo"**, and the date farm's video is an animated placeholder. These are not real sales.

## Who tested it

Three people outside our team tested the live app on their own devices, using the live link, then answered a short feedback form on 15 December 2026. We record roles only, never names.

| # | Tester (role) | Device | How they tested | Date |
|---|---|---|---|---|
| 1 | Student, Dubai | Laptop | Live link, then feedback form (partly completed) | 15 Dec 2026 |
| 2 | Student, Dubai, UAE | Laptop | Live link, then feedback form | 15 Dec 2026 |
| 3 | Student, Dubai | Android phone | Live link, then feedback form | 15 Dec 2026 |

The form included check questions with one right answer (for example "When you sent an order, did you have to pay?"), so we could see whether each tester really went through each step.

### Tester 1: student (laptop)

- **What they did:** opened the producer page and sent an order. Did not try AR or the Arabic version.
- **What worked:** correctly saw the producer's story, products and prices, and that an order needs no payment ("the producer contacts me to confirm").
- **What confused them:** thought a question would be answered by email (the answer appears on the page), and was not sure what "Reserve from the next harvest" does.
- **Rating:** not given. They did not answer whether we may quote them, so we don't.

### Tester 2: student (laptop)

- **What they did:** the whole visitor journey: the producer page, AR, a question, an order, and the Arabic version.
- **What worked:** every check question was answered correctly: the producer page, the maker video playing on the card, the answer appearing on the page, no payment for orders, and the harvest reservation. Ease of use **5 / 5**; "Yes, everything" worked as expected; would buy from a local producer this way.
- **What didn't work:** in the Arabic version "something looked wrong" (no detail given).
- **In their words:** *"No, I didn't get stuck or feel unsure anywhere."*

### Tester 3: student (Android phone)

- **What they did:** used the app on a phone, including scanning the card.
- **What worked:** an answer to their question appeared on the page, and they understood the harvest reservation. Would buy from a local producer this way.
- **What confused them or didn't work:** got stuck at **card scanning**. Ease of use **3 / 5**; worked "mostly". Their answers to three check questions (a payment page, the card turning into a map, paying by card) describe things the app does not do, so they most likely did not get through those steps.
- **In their words:** stuck at the *"Card scanning stage"*; one thing to improve: *"speed"*.

## What we learned

- **The core journey works for people who complete it.** Tester 2 went through every step, including AR, without help and rated it 5/5. Two of three testers understood that orders need no payment and that a question gets an answer on the page.
- **Card scanning (AR) is the hardest step.** One tester got stuck there on an Android phone, and one did not try it. While checking, we also found that a producer without a maker video shows only a plain "Meet the maker" panel in AR, which looks broken. Next steps: give every sample producer a video, show clearer scanning tips (print at 100% on matte card, fill the frame, good light, not from a screen), and test on more Android phones.
- **Speed matters.** One tester asked for more speed. AI answers on the live site take about 9 seconds when the free AI service is busy. Next step: show progress while the answer is written, and answer common questions from approved facts straight away.
- **The Arabic version needs a review.** One tester saw "something wrong" in Arabic. We will ask for details and have a native speaker check the visitor page.
- **"Reserve from the next harvest" needs clearer wording.** One tester wasn't sure what it does. The order sheet now offers it as a second option next to "Order now", called "Next harvest".

## Evidence

- Demo video: https://youtu.be/2C1i080kH6A
- Live demo: https://living-card-sable.vercel.app
- Screenshots: [`docs/screenshots/`](docs/screenshots/)
- Tester answers: kept privately by the team (they include where testers live). Roles and quotes above are shared with permission.
