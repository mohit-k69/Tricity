# Tricity AutoHub: Product Requirements Document

**Product:** Tricity AutoHub (shown as "Tricity Auto") · **Market:** Chandigarh, Mohali and
Panchkula · **Status:** Live · **Updated:** 3 December 2026

## 1. Summary & Vision

Tricity Auto is a phone-first, multi-brand car dealership app for the Tricity region. It brings
cars from the region's showroom hubs into one clean digital showroom. The hubs are Sector 26,
Sector 37D, Industrial Area Phase 1, 2 and 8B, Phase 7, Sector 66 and Sector 14. The app adds an
AI buying advisor, **Rizz AI**, that answers from live stock and official dealership policies,
and it lets shoppers book a test drive in a few taps.

**Problems it solves**

- **Fragmented discovery:** stock is spread across many showrooms in three cities.
- **Unclear pricing and policies:** loan, refund, warranty and trade-in rules are buried in fine
  print or only explained over the phone.
- **Slow test-drive scheduling:** phone calls, waiting, and no easy way to change plans.

**Business goals**

- Turn browsing into test drives.
- Answer policy questions instantly and consistently.
- Build trust with exact prices and live availability.
- Keep the car list effortless for staff to update.
- Showcase the AI advisor.

## 2. Users

| Persona                            | Goal                                                 | What we give them                                                                  |
| ---------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------- |
| **Casual Shopper** (not signed in) | See what's available nearby and understand the rules | Open browsing, a city filter, prices in ₹ Lakh and Rizz AI, with no account needed |
| **Registered Buyer** (signed in)   | Book and manage test drives                          | One-step sign-in, a short booking form, and rescheduling or cancelling at any time |
| **Dealership Staff**               | Keep prices and availability correct                 | Changes made in the back office reach shoppers automatically                       |

## 3. Features

| #   | Feature                       | What it does                                                                                                                                | Key rules                                                                                                                                                                                                                                                                                                                       |
| --- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | **Showroom & City Discovery** | City buttons: All, Chandigarh, Panchkula, Mohali. "All" shows one row per city with its 10 newest cars; choosing a city shows its full list | 12 cars per page. Sort options: Recently added (the default), Price low to high, Price high to low, Year newest first. Cards glide in from top to bottom, with no motion if the device asks for reduced motion. Loading, empty and error screens all offer a way forward                                                        |
| F2  | **Clutter-Free Car Cards**    | Each card shows the photo, Make & Model, a "Year · Fuel · Transmission" line and the price                                                  | Prices show as ₹14.52 Lakh, with the full ₹14,52,000 on hover. A grey car tile replaces a missing photo. Reserved and Sold cars carry a badge and can't be booked                                                                                                                                                               |
| F3  | **One-Step Account Sign-In**  | A single email and password screen                                                                                                          | Signs in returning users and creates an account for new emails. A wrong password gets a clear message. Passwords need at least 6 characters. A connection problem never creates an account by mistake. Google sign-in is built but hidden                                                                                       |
| F4  | **Test-Drive Booking**        | A short form opened from any car's **Book Test Drive** button                                                                               | Available cars only. The form asks for name, phone (10 to 13 digits), showroom (defaults to the car's city) and date (today to 60 days ahead, defaulting to tomorrow). Guests sign in first, then the form opens by itself. The showroom calls to confirm a time                                                                |
| F5  | **My Bookings**               | The customer's own test drives, listed newest first                                                                                         | Customers can reschedule (new date or showroom) or cancel. Cancelling asks for confirmation first                                                                                                                                                                                                                               |
| F6  | **Rizz AI Buying Advisor**    | A chat, typed or spoken, about cars, prices and dealership rules. Open to everyone                                                          | Uses the **Smart Dual-Source AI Engine**: the live car list plus four policy guides. Answers can include recommended cars (bookable) and their sources. It remembers the last 8 messages and stops waiting after 60 seconds. Friendly errors offer Try again. Voice input understands Indian English in Chrome, Edge and Safari |
| F7  | **Profile & Account**         | The customer's name, email and bookings, plus sign out and delete account                                                                   | Names can be up to 60 characters. Deleting the account also removes all of its bookings, after a confirmation step                                                                                                                                                                                                              |
| F8  | **First-Visit Guide**         | A one-time pointer that introduces Rizz AI                                                                                                  | Appears 1.5 seconds into a first visit. Shown once per device, never to returning or signed-in users                                                                                                                                                                                                                            |
| F9  | **Test-Drive Updates Inbox**  | The bell icon's inbox, for booking updates only                                                                                             | The screen and the wording for updates are built, but it doesn't receive real updates yet                                                                                                                                                                                                                                       |
| F10 | **Live Showroom Catalog**     | One live list of 50 cars: 2025–2026 models in Petrol, Diesel, CNG, Hybrid and Electric, each marked Available, Reserved or Sold             | Staff edits show up when a shopper reloads, or returns after 30 or more seconds away. Rizz AI's car picks always show the current price and availability                                                                                                                                                                        |

**Across the app:** two tabs (Explore and Rizz AI), the phone's back gesture closes screens and
panels, screen readers get spoken labels throughout, and on large screens the app shows in a
phone-width frame.

## 4. Dealership Policies (used by Rizz AI)

| Guide                            | Key terms                                                                                                                                                                                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Financing & Loans**            | Minimum down payment is 15% for Petrol, Diesel, CNG and Hybrid cars and 10% for Electric. Rates are tiered by CIBIL score. Electric cars get a 0.25% interest discount. The bank's foreclosure terms apply                                                    |
| **Test Drives & Booking Tokens** | Test drives are free on Available cars; waitlist rules apply to Reserved and Sold cars. The refundable token is ₹10,000–₹25,000: 100% back within 7 days, 50% on days 8–14, nothing after 14 days                                                             |
| **Warranty & Returns**           | 3 years / 1,00,000 km standard warranty. 8 years / 1,60,000 km for the electric battery. 2 years of roadside assistance. Cars can be exchanged within 7 days / 300 km, with no cash refunds and a ₹35,000 deduction once permanent RTO registration is issued |
| **Trade-In & Exchange**          | Private (white-plate) cars up to 10 years old and 1,20,000 km. 150-point inspection. Quotes are locked for 7 days. Exchange bonus of ₹20,000–₹35,000                                                                                                          |

## 5. Privacy & Quality

- **Built-in Privacy & Access Rules:** anyone can browse cars. Customers can see and change only
  their own bookings, and only the date, showroom and status. Only Rizz AI reads the policy
  guides.
- **Only approved car details** reach a shopper's device. Internal AI data and owner reviews never
  do. The app carries only the public visitor key, and it won't start if given a staff master
  key.
- **Friendly messages only:** shoppers never see technical error details.
- **53 Automated Quality Checks** cover sign-in, booking rules, prices and card text, the live
  car list, Rizz AI, the first-visit guide and the wording of messages. A single command runs
  them before shipping, along with a full build of the app.

## 6. Success Measures (proposed)

The app doesn't record usage yet, so targets are still to be agreed.

- **Bookings:** the share of visitors who tap Book Test Drive, and the share of forms confirmed.
- **Sign-in:** the share of sign-in attempts that succeed.
- **Self-service:** reschedules and cancellations done in the app rather than by phone.
- **Rizz AI:** answers without errors, time to answer, and policy answers that cite a source.
  Regular spot-checks confirm prices and policy figures are accurate.
- **AI-driven sales:** bookings started from a Rizz AI recommendation.

## 7. Known Gaps & Next Steps

- **Cancelling deletes the booking** instead of keeping a "Cancelled" record. Recommendation:
  keep the record for history and follow-up.
- **The updates inbox** isn't connected to real booking changes yet.
- **Not in the app yet:** waitlists for Reserved or Sold cars, paying the booking token, choosing
  a time slot, and warnings about duplicate bookings.
- **No car detail screen:** fuel efficiency, body type, seats and colour aren't shown anywhere.
- **No usage tracking**, and the quality checks are run by hand rather than automatically.
- **The first-visit guide** uses a technical acronym that should be reworded in plain language.
- **Setup:** account deletion needs a one-time back-office step, and Google sign-in stays hidden
  until it's enabled.

**Open questions:**

- Should cancelled bookings be kept?
- Should waitlists and token payments happen in the app?
- Should test-drive updates also go out by SMS or WhatsApp?
- What targets should we set for the success measures?
