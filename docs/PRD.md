# Tricity AutoHub: Product Requirements Document

|                  |                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------ |
| **Product**      | Tricity AutoHub (shown to shoppers as **Tricity Auto**)                                    |
| **Document**     | Product Requirements Document (PRD), written from the product as it works today            |
| **As of**        | 3 December 2026                                                                            |
| **Market**       | The Tricity region of India: Chandigarh, Mohali and Panchkula                              |
| **Status**       | Live: showroom, sign-in, test-drive booking and the Rizz AI buying advisor are all working |
| **Who it's for** | Leadership, design, sales, operations, recruiters and anyone new to the product            |

> **How to read this document.** Sections 1 and 2 explain why the product exists and who it
> serves. Section 3 walks through every feature the way a shopper meets it. Sections 4 to 7 are
> reference material: every rule, limit, policy and privacy promise in one place. Sections 8 to 10
> cover how we measure success, what is deliberately not built yet, and open decisions. A glossary
> and a list of every message shoppers can see are at the end.

---

## Contents

1. [Executive Summary & Product Vision](#1-executive-summary--product-vision)
2. [Who Uses the Product & What They Need](#2-who-uses-the-product--what-they-need)
3. [What We Built: Features & User Flows](#3-what-we-built-features--user-flows)
4. [Business Rules & Limits at a Glance](#4-business-rules--limits-at-a-glance)
5. [Dealership Policy Knowledge Base](#5-dealership-policy-knowledge-base)
6. [Privacy, Trust & Safety](#6-privacy-trust--safety)
7. [Quality: 53 Automated Quality Checks](#7-quality-53-automated-quality-checks)
8. [How We Measure Success](#8-how-we-measure-success)
9. [Not Built Yet, Known Gaps & Recommendations](#9-not-built-yet-known-gaps--recommendations)
10. [Open Questions & Next Steps](#10-open-questions--next-steps)
11. [Appendix A: Glossary](#appendix-a-glossary)
12. [Appendix B: Every Message a Shopper Can See](#appendix-b-every-message-a-shopper-can-see)

---

## 1. Executive Summary & Product Vision

### The shopper's problem

Buying a car in the Tricity today is slow and scattered:

- **Discovery is fragmented.** Stock is spread across many showrooms in three cities. Shoppers
  jump between websites, listings and phone calls to see what is actually available.
- **Prices and policies are unclear.** Down payments, loan rates, booking-token refunds,
  warranties and trade-in rules are hard to find, written in fine print, or only explained over
  the phone.
- **Booking a test drive takes too long.** It usually means calling a showroom, waiting on hold,
  and repeating details, with no easy way to change or cancel later.

### Why Tricity AutoHub exists

Tricity AutoHub is a multi-brand car dealership app for the Tricity region. It puts every car from
across Chandigarh, Mohali and Panchkula in one **clean, clutter-free digital showroom**, pairs it
with an **AI buying advisor (Rizz AI)** that answers questions using live stock and official
dealership policies, and lets a shopper **book a test drive in a few taps**.

It covers the region's main car hubs, including Sector 26, Sector 37D, Industrial Area Phase 1,
Phase 2 and Phase 8B, Phase 7, Sector 66 and Sector 14.

### Core value proposition

| For shoppers                                                                | For the dealership                                                     |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| See every available car in the region, with real prices, in one place       | One showroom for all stock, always up to date without app updates      |
| Get honest answers about cars, loans, refunds and warranties, at any hour   | Fewer repetitive phone calls about policies; answers stay consistent   |
| Book, reschedule or cancel a test drive in a few taps, without a phone call | More test-drive bookings, captured with name, phone, showroom and date |
| A calm, focused screen with no ads, clutter or pressure                     | A modern brand presence that shows off the dealership's use of AI      |

### Business goals

1. **Turn browsing into test drives.** Every car card leads straight to a booking.
2. **Answer policy questions instantly and accurately**, from the official policy guides, so staff
   spend less time on repeat questions.
3. **Build trust** by showing exact prices, live availability (Available, Reserved, Sold) and the
   source of every policy answer.
4. **Keep the catalog effortless to run.** Staff change prices or availability once and every
   shopper sees it, with no app release.
5. **Showcase the AI advisor.** The product is also a flagship demonstration of the Rizz AI
   advisor for business partners and hiring managers (see the first-visit guide, F8).

### The product at a glance

The app is built for phones first. On a computer it appears as a phone-width app in the middle of
the screen. It has two main tabs:

- **Explore**: the digital showroom (browse, filter by city, sort, book a test drive).
- **Rizz AI**: the AI buying advisor (ask anything about cars or dealership rules).

Around these sit the **Profile** sheet (sign in, my bookings, account settings), the **test-drive
updates inbox** (bell icon) and a one-time **first-visit guide** that points newcomers to Rizz AI.

---

## 2. Who Uses the Product & What They Need

| Persona                                              | What they want to do                                                                                  | Friction we remove                                                                                                                |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Casual Shopper** (not signed in)                   | Browse live stock across the Tricity, filter by city, compare prices in ₹ Lakh, ask Rizz AI questions | No sign-up wall: browsing and the AI advisor are fully open. Prices are shown plainly, and policy answers come with their source. |
| **Registered Car Buyer** (signed in)                 | Book test drives quickly, then view, reschedule or cancel them anytime                                | One combined sign-in / sign-up step, a short booking form with smart defaults, and self-service changes with no phone call.       |
| **Dealership Operations** (staff)                    | Change prices, mark cars Available / Reserved / Sold, add new cars                                    | Edits made in the dealership's back office appear for shoppers automatically. Nothing to republish.                               |
| **First-time Evaluator** (partner or hiring manager) | Understand quickly what makes the product special                                                     | A one-time guide points them straight to Rizz AI, the product's centrepiece.                                                      |

### Casual Shopper

- **Goal:** "Show me what's actually available near me, at what price, and help me understand the
  rules before I commit."
- **Needs:** a quick overview of each city, a full sortable list per city, honest prices, clear
  availability, and an advisor that answers without asking for an account.
- **Moment of truth:** tapping **Book Test Drive**. That is the only point where the app asks them
  to sign in, and it then opens their booking automatically once they have.

### Registered Car Buyer

- **Goal:** "Lock in a test drive for the car I like, at the showroom and date that suit me."
- **Needs:** a form that remembers their name, sensible default dates, instant confirmation, and
  one place (**My bookings**) to reschedule or cancel.

### Dealership Operations

- **Goal:** "When a car is sold or repriced, every shopper should see it right away."
- **Needs:** a live catalog where changes show up for shoppers without manual app updates, and an
  advisor that quotes the same prices and policies the showroom does.
- **Note:** staff work in the dealership's back-office tools. There is no staff screen inside the
  shopper app (see Section 9).

---

## 3. What We Built: Features & User Flows

Every feature below lists **what it is**, **why it matters**, **how it works step by step**, and
the **rules and edge cases** it follows.

### F1. Clean Showroom & City Discovery

**What it is.** The Explore tab is the digital showroom. A row of city buttons at the top lets
shoppers switch between an overview of the whole region and one city's full stock.

**Why it matters.** Shoppers can compare cities at a glance, then go deep on one city without
noise.

**Top bar.** Bell icon for test-drive updates (left), the **Tricity Auto** name (centre), and the
profile button (right), which shows the shopper's initials once signed in. A thin line appears
under the top bar once the page is scrolled.

**City buttons,** in this order: **All · Chandigarh · Panchkula · Mohali**. Picking a different
city takes the shopper back to the top of the page. Tapping the city already selected does
nothing.

#### "All" view: one row per city

1. Three rows appear in this order: **Cars in Chandigarh**, **Cars in Panchkula**, **Cars in
   Mohali**.
2. Each row shows that city's **10 newest cars**, side by side, swiped sideways.
3. The whole heading line of a row (title plus arrow) opens that city's **full list page**, with
   a back arrow. The phone's back gesture also returns to the overview.
4. Each row remembers how far it was swiped, so switching to a city and back keeps the shopper's
   place.
5. A city's full list page always opens scrolled to the top.

#### Single-city view: full, sortable list

1. Shows the city's cars as large cards in a vertical list, **12 cars per page**.
2. A count line above the list says how many cars match (for example "24 cars", or "1 car").
3. A **Sort** button opens a "Sort by" panel with four choices:

   | Sort choice                  | Meaning                 |
   | ---------------------------- | ----------------------- |
   | **Recently added** (default) | Newest arrivals first   |
   | **Price: Low to High**       | Cheapest first          |
   | **Price: High to Low**       | Most expensive first    |
   | **Year: Newest first**       | Latest model year first |

4. When a sort other than the default is active, the button shows its name in the brand colour.
   Picking the sort already active just closes the panel.
5. Cars with the same price or year are always listed in the same order (newest added first),
   so pages never repeat or skip a car.
6. The chosen sort is remembered for the rest of the visit and applies to every city's list.
   Changing it returns to page 1 and scrolls to the top.
7. **Pager:** "Previous · Page X of Y · Next" appears only when there is more than one page. The
   buttons are disabled at the first and last page and while the next page loads. Changing page
   scrolls back to the top.
8. While the next page or sort loads, the current cards stay visible but dimmed, so the screen
   never flashes empty.
9. Each city starts on page 1.

#### Smooth top-to-bottom card entrance

- Whenever a new city, sort or page is shown, the cards **fade in and glide down into place, top
  to bottom**.
- Each card takes 0.4 seconds. Each next card starts 45 thousandths of a second (0.045 s) after
  the one above, and no card ever waits more than 0.3 seconds, so long lists never feel slow.
- In the "All" view, lower rows start slightly later than higher ones, and cards within a row
  follow left to right.
- The animation plays only once the new cards have actually arrived, never twice for the same
  results.
- **Motion sensitivity:** shoppers who have asked their phone or computer to reduce motion get no
  card animations and no sliding screen transitions.

#### Loading, empty and error states

| Situation                        | What the shopper sees                                                                                                                     |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Cars are loading                 | Three grey placeholder cards in the card's shape                                                                                          |
| A city has no cars               | "No cars in [city] right now. New cars are added regularly." (full list adds "Check another city in the meantime.")                       |
| Cars couldn't be loaded          | "Couldn't load cars. Check your connection and try again." with a **Try again** button (the app also retries a few times by itself first) |
| Cars were removed while browsing | If the shopper is on a page that no longer exists, the list steps back to the last page that has cars                                     |

#### Live updates

- The catalog refreshes when the page is reloaded, and when the shopper comes back to the app
  after more than 30 seconds away. Staff changes to price or availability therefore reach
  shoppers without any app update.

---

### F2. Clutter-Free Car Cards

**What it is.** One card design is used everywhere: in Explore rows, in city lists and in Rizz AI
recommendations.

**Why it matters.** Shoppers decide in seconds. Each card shows only what helps that decision.

**Information order, top to bottom:**

1. **Photo.** Square in rows, wide (16:10) in lists. Photos load only as they come into view.
   If a photo is missing or fails to load, a **grey tile with a car outline** appears instead,
   so the layout never breaks.
2. **Availability badge** on the photo's top-left corner: **Reserved** or **Sold**. Available
   cars carry no badge. A sold car's photo is also faded.
3. **Make & Model**, for example "Hyundai Creta".
4. **One summary line: Year · Fuel · Transmission**, for example "2025 · Petrol · Automatic".
   Missing parts are simply left out.
5. **Price in Indian Lakh**, for example **₹14.52 Lakh** (always two decimals). Hovering with a
   mouse shows the exact full figure in Indian digit grouping, for example **₹14,52,000**. If a
   price is missing, the space is left blank rather than showing a wrong figure. In rows the price
   sits under the summary line; in lists it sits opposite the name, in larger bold type.
6. **Book Test Drive** button: a small pill in rows, a full-width brown button in lists.
   - **Available** cars: the button is active.
   - **Reserved or Sold** cars: the button is greyed out and can't be tapped. Hovering explains
     "This car is reserved" (or "sold"), and screen readers hear "Book test drive unavailable,
     [car] is reserved".

**Fuel efficiency rule (built, deliberately kept off the card).** The product has a tested rule
for showing efficiency in the right unit for each fuel:

| Fuel type              | Shown as                       | Example      |
| ---------------------- | ------------------------------ | ------------ |
| Petrol, Diesel, Hybrid | Kilometres per litre           | "18.4 kmpl"  |
| CNG                    | Kilometres per kilogram        | "26.5 km/kg" |
| Electric               | Driving range on a full charge | "452 km"     |

Figures show at most one decimal place. If the figure is missing, nothing is shown. To keep cards
clutter-free, this line is **not on the card face today**; it is ready for a future car detail
view (see Section 9).

**Deliberately left off the card:** long descriptions, spec chips, body type, seats, colour and a
repeat of the city. The full car name (year, make, model and variant, such as "2025 Hyundai
Creta SX(O)") is used for screen readers and in bookings.

---

### F3. One-Step Account Sign-In

**What it is.** A single email-and-password flow that **signs in returning customers and creates
an account for first-time visitors automatically**. No separate "sign up" form.

**Why it matters.** Shoppers don't have to remember whether they already have an account. One
flow, one password, done.

**Where it appears.** In the Profile sheet (profile button, top right of Explore), and
automatically when a signed-out shopper taps **Book Test Drive**.

#### Flow

1. **Email step.** Heading "Sign in or sign up", subtitle "Book test drives and keep your details
   in one place." The shopper types their email and taps **Continue with email**. The button
   stays disabled until something is typed. A note explains: "One step for both: we sign you in
   if you have an account, or create one if you don't."
2. **Password step.** Heading "Enter your password", with the email shown underneath and a **Use
   a different email** link back. A show/hide control reveals the password. A hint says "New to
   Tricity Auto? We'll create your account with this password (at least 6 characters)." The
   shopper taps **Continue**.
3. **What happens next:**
   - **Returning customer, right password:** signed in. The sheet closes and a message says
     "Welcome back, [first name]" (or just "Welcome back" if no name is saved).
   - **New email:** the account is created and the shopper is signed in. The sheet stays open on
     the profile with "Your account is ready. Welcome to Tricity Auto!" and invites them to add a
     name: "Add your name so the dealer knows who's coming for the test drive." Saving the name
     closes the sheet with an **All set** message and a green tick.
   - **Existing email, wrong password:** "Incorrect password for this account. Please try
     again." The password box is cleared and ready for another try.

#### Rules and limits

| Rule              | Detail                                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------- |
| Email format      | Something before an @, a domain with a dot, an ending of at least 2 letters, no spaces                  |
| Email matching    | Capital letters and extra spaces are ignored: "Asha@Mail.com " and "asha@mail.com" are the same account |
| Password length   | At least 6 characters                                                                                   |
| Name length       | Up to 60 characters; extra spaces are tidied away                                                       |
| Sign-in method    | Email and password only. "Continue with Google" is built but hidden until it is switched on             |
| Staying signed in | Shoppers stay signed in on that device after closing or reloading the app, until they sign out          |

#### Edge cases

- **Connection problems or too many attempts never create an account by accident.** The app only
  tries to create an account when the email and password simply don't match an existing one.
- Too many attempts: "Too many attempts. Please wait a moment and try again."
- No connection: "Couldn't reach Tricity Auto. Check your connection and try again."
- Bad email: "Enter a valid email address, like name@example.com." Empty password: "Enter a
  password." Short password: "Use at least 6 characters."
- Closing the sheet and reopening it always starts again at the email step.
- **Known trade-off:** for privacy, the sign-in service never reveals whether an email already has
  an account. So the app tries to sign in first and only then tries to create an account. The
  wording for a wrong password is therefore slightly less precise than it could be.

---

### F4. Test-Drive Booking

**What it is.** A short booking form that opens from any car's **Book Test Drive** button, in
Explore or in a Rizz AI recommendation.

**Why it matters.** It replaces a phone call with a form that takes under a minute.

#### Flow for a signed-out shopper

1. Taps **Book Test Drive** on an available car.
2. The sign-in sheet opens (F3), and the app remembers which car they chose.
3. Once signed in, the sign-in sheet slides away and the booking form for that car **opens by
   itself** about a third of a second later.
4. If they close the sign-in sheet without signing in, the chosen car is forgotten.

#### Flow for a signed-in shopper

1. Taps **Book Test Drive**: the booking form opens straight away, with fresh fields every time.
2. The form, titled **Book a test drive**, shows:
   - a summary of the car: photo, make and model, variant and year, location (for example
     "Sector 26, Chandigarh", never repeating the city twice), and the price in Lakh;
   - **Your name**: filled in from their profile;
   - **Phone number**: example shown, "98765 43210";
   - **Showroom**: three buttons (Chandigarh, Mohali, Panchkula), set to the car's own city;
   - **Preferred date**: a date picker, set to **tomorrow**, because same-day slots are rarely
     free.
3. Taps **Confirm test drive**. A spinner shows while it saves.
4. On success the form closes and a message confirms the date, for example "Test drive booked for
   Sun, 20 Dec 2026", with a green tick.
5. A note under the button sets expectations: "The showroom will call you to confirm a time. You
   can reschedule or cancel from your profile."

#### Rules and limits

| Field / rule   | Requirement                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------- |
| Which cars     | **Available** cars only. Reserved and Sold cars can't be booked (button disabled)                             |
| Name           | Required; up to 80 characters can be typed; extra spaces are tidied                                           |
| Phone          | 10 to 13 digits; may start with +; spaces and dashes allowed; up to 20 characters can be typed                |
| Showroom city  | Must be Chandigarh, Mohali or Panchkula                                                                       |
| Preferred date | From **today** up to **60 days ahead**; must be a real calendar date. "Today" is the shopper's own local date |
| Time of day    | Not chosen in the app: the showroom calls to agree a time                                                     |
| New booking    | Saved as **Confirmed**, linked to the signed-in customer                                                      |
| Signing out    | Signing out (or deleting the account) closes any open booking form                                            |

#### Messages when something is wrong

The first problem found is shown just above the **Confirm test drive** button, the matching field
is outlined in red, and the cursor jumps to it:

- "Enter your name."
- "Enter a valid phone number, like 98765 43210."
- "Choose a date between today and the next 60 days."
- Anything unexpected: "Something went wrong with your booking. Please try again."

The same checks run again behind the scenes before anything is saved, so a booking can never be
stored with a missing name, phone, date, car or showroom.

---

### F5. My Bookings: View, Reschedule & Cancel

**What it is.** A list of the signed-in customer's own test drives, inside the Profile sheet
(**My bookings**).

**Why it matters.** Customers manage their plans themselves, any time, without calling.

#### What each booking shows

- The car's photo and full name (if the car is no longer in the catalog, it shows "Car [reference
  number]").
- A status badge: **Confirmed** or **Cancelled**.
- The date (for example "Sun, 20 Dec 2026") and "[City] showroom".
- Bookings are listed **newest first**.

#### Reschedule (confirmed bookings only)

1. Tap **Reschedule**. A small form opens under that booking.
2. **New date** starts on the booked date, or tomorrow if that date has passed. Same 60-day limit
   as booking. **Showroom** can also be changed.
3. Tap **Save new date**. A confirmation appears at the top: "Rescheduled to [date], [city]".
4. If nothing was changed, saving simply closes the form. **Keep current date** closes it too.

#### Cancel

1. Tap **Cancel**. A confirmation asks "Cancel this test drive?" with **Yes, cancel** and
   **Keep it**.
2. Confirming **removes the booking from the list** and shows "Test drive for [car] cancelled".
3. For a booking already marked Cancelled, the button reads **Remove**, the question is "Remove
   this booking?" with **Yes, remove** and **Keep it**, and the confirmation says "Booking
   removed".

> **Important behaviour:** cancelling today **removes the booking record entirely**; it is not
> kept as "Cancelled". See Section 9 for the recommendation.

#### Rules and edge cases

- Only one booking's form or confirmation is open at a time.
- Customers can only see and change **their own** bookings. Only the date, showroom and status
  can ever be changed; a booking can't be moved to someone else.
- If a booking was already removed (for example, on another device): "We couldn't find that
  booking."
- Confirmations appear inside the sheet for about 2.4 seconds, because the usual pop-up messages
  sit behind open sheets.
- **Loading:** two grey placeholder rows. **Error:** "Couldn't load your bookings. Check your
  connection and try again." with **Try again**. **Empty:** "No test drives yet. Tap "Book Test
  Drive" on any available car to book one."
- A **Profile** link at the top returns to the profile and puts the shopper back on the
  "My bookings" button.

---

### F6. Rizz AI: The AI Buying Advisor

**What it is.** A chat tab where anyone, signed in or not, can ask about cars, prices or
dealership rules in plain language, by typing or speaking.

**Why it matters.** It answers the questions shoppers would otherwise call about, instantly,
consistently and with its sources shown.

#### The Smart Dual-Source AI Engine

Rizz AI combines two sources of truth:

1. **The Live Showroom Catalog:** exact prices, fuel types, cities and availability, as they are
   right now.
2. **The four official Dealership Policy Guides:** financing, test drives and booking tokens,
   warranty and returns, and trade-ins (see Section 5).

So a question like "Which electric cars under ₹20 lakh are available in Mohali, and what down
payment would I need?" can be answered with real cars **and** the real loan rules. The engine runs
on the dealership's secure systems; the app sends the question and shows the answer.

#### Flow

1. **Empty screen:** a sparkle icon, "How can I help you today?" and "Ask about cars across
   Chandigarh, Panchkula and Mohali."
2. **Four suggestion buttons**, which send their question immediately:
   "SUVs in Mohali", "Cars under ₹8 lakh", "Automatic sedans", "Electric cars".
3. **Typing a question:** the message box says "Ask Rizz AI anything". The send arrow appears only
   once something is typed. Enter sends; Shift + Enter starts a new line. The box grows to about
   five lines.
4. While Rizz AI works, three animated dots show it is typing.
5. **The answer** appears with the Rizz AI badge and can include:
   - **Formatted text:** paragraphs, bulleted and numbered lists, and bold words. Headings show
     as plain text.
   - **Recommended cars:** a sideways row of the same car cards as Explore, each with a working
     **Book Test Drive** button (same sign-in rule as F4).
   - **Sources:** a "Sources" label with small badges naming the policy guides or listings the
     answer used. Badges with a link open in a new tab; hovering shows the quoted passage.
6. The conversation is kept while switching between Explore and Rizz AI.

#### Rules

| Rule                          | Detail                                                                                                                                               |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Who can use it                | Everyone. Signed-in customers' questions are sent with their identity, so the advisor knows who is asking                                            |
| One question at a time        | A new question can't be sent until the current answer arrives                                                                                        |
| Conversation memory           | Each question goes with the **last 8 messages** for context; very long messages are shortened to 2,000 characters; failed answers are never included |
| Answer time limit             | If no answer arrives within **60 seconds**, the app stops waiting and offers **Try again**                                                           |
| Recommended cars stay current | Price and availability are refreshed from the Live Showroom Catalog before the cards show. Cars no longer in the catalog are left out                |
| If the refresh fails          | Cars the advisor described completely (name and price) are still shown                                                                               |
| Cars without words            | If the advisor returns cars but no text: "Here are some cars that match what you asked for."                                                         |
| Duplicates                    | The same car or source is never shown twice in one answer                                                                                            |
| Safe display                  | Answers are shown as plain text with simple formatting, so an answer can never change or break the page                                              |
| After a reload                | The conversation starts fresh                                                                                                                        |

#### When something goes wrong

Failures appear inline, in a soft red box, with a **Try again** button that asks the same question
again without repeating the shopper's message. Typing a new question instead replaces the failed
one.

| Situation                   | Message                                                                          |
| --------------------------- | -------------------------------------------------------------------------------- |
| No connection               | "Couldn't reach Rizz AI. Check your connection and try again."                   |
| Took longer than 60 seconds | "Rizz AI is taking too long to answer. Please try again."                        |
| Too many questions at once  | "Rizz AI is getting a lot of questions right now. Please try again in a moment." |
| Sign-in expired             | "Your session has expired. Sign in again, or try again as a guest."              |
| The advisor had a problem   | "Rizz AI ran into a problem answering that. Please try again."                   |
| No answer and no cars       | "Rizz AI didn't have an answer for that. Please try again or rephrase."          |

#### Voice input

- A microphone button lets shoppers **speak their question** (Indian English). While listening,
  the button pulses and the box says "Listening…". Words appear as they are spoken and are added
  after anything already typed. Sending stops listening.
- Works in Chrome, Edge and Safari; not in Firefox.

| Situation              | Message                                                            |
| ---------------------- | ------------------------------------------------------------------ |
| Browser can't do voice | "Voice input isn't supported in this browser."                     |
| Microphone blocked     | "Microphone access is blocked. Allow it in your browser settings." |
| Nothing heard          | "Didn't catch that. Tap the mic and try again."                    |
| No microphone          | "No microphone found."                                             |
| No internet            | "Voice input needs an internet connection."                        |
| Anything else          | "Voice input stopped. Please try again."                           |

---

### F7. Profile & Account Control

**What it is.** The signed-in view of the Profile sheet.

**What customers see and can do:**

- **Initials badge** (from their name, or their email if no name) and their name as the heading
  ("Your profile" if none). A line says "Signed in with email".
- **Name:** editable. A **Save** button appears only when the name has changed; a short
  "Saved ✓" appears for about 1.6 seconds afterwards. Rule: 1 to 60 characters ("Enter your name
  (up to 60 characters).").
- **Email:** shown, not editable.
- **My bookings:** opens F5.
- **Sign out:** ends the visit's sign-in; message "Signed out".
- **Delete account:**
  1. Opens "Delete your account?": "This permanently deletes your account and your test-drive
     bookings for [email]. This can't be undone."
  2. **Cancel** is pre-selected as the safe choice; **Yes, delete my account** confirms.
  3. All of the customer's bookings are deleted, then the account itself; the device is signed
     out and a message says "Account deleted".
  4. If something goes wrong, the customer stays signed in and is told why ("Couldn't delete your
     account. Please try again." or "Please sign in again.").
  5. This feature needs a one-time setup step in the dealership's back office. Until then,
     customers see "Account deletion isn't set up yet. Please try again later."

---

### F8. First-Visit Guide

**What it is.** A one-time pointer that introduces first-time visitors to Rizz AI.

**Why it matters.** Rizz AI is the product's centrepiece. Many visitors, including partners and
hiring managers, would otherwise only browse cars.

**How it works:**

1. About **1.5 seconds** after a first visit, on the Explore home with nothing else open, the app
   softly blurs everything except the **Rizz AI** tab, rings it, and shows a hand moving towards
   it.
2. A card reads **Try Rizz AI** ("Ask it about cars, prices or dealer policies across Chandigarh,
   Panchkula and Mohali") with **Try Rizz AI** and **Not now**.
3. The Rizz AI tab itself stays tappable through the gap. Tapping the blur, the close button,
   **Not now** or the Escape key dismisses it.

**Rules:**

- Shown **once per device**, and remembered as soon as it appears, even if the visitor leaves.
- Never shown to returning visitors, to signed-in customers, or to anyone who opens Rizz AI
  before it appears.
- If the browser blocks the app from remembering things, it is shown once for that visit and the
  app carries on normally.

---

### F9. Test-Drive Updates Inbox

**What it is.** The bell icon on Explore opens an inbox that is **only for test-drive updates**:
no offers, marketing or app news.

**Built so far:**

- The inbox screen with a back arrow, a red dot on the bell for unread updates, and the empty
  state: "No notifications yet. When you book a test drive, updates about it (confirmed,
  rescheduled or cancelled) will show up here."
- The wording for each update type:
  - **Test drive booked:** "[car] · [day, date, time] · [location]"
  - **Test drive rescheduled:** "[car] moved from [old slot] to [new slot] · [location]"
  - **Test drive cancelled:** "[car] · [slot] · [location]"
- Update times read naturally: "Just now", "5m ago", "2h ago", "3d ago", then a date such as
  "20 Dec" after a week.

**Not yet connected:** the inbox doesn't receive real updates yet, so today it is always empty
(see Section 9).

---

### F10. Navigation, Layout & Accessibility

- **Two tabs** at the bottom: **Explore** and **Rizz AI**. Screens slide sideways like pages, and
  each tab keeps its place and scroll position.
- **Tapping Explore again** steps back out of a city page or the inbox; if already on the
  overview, it scrolls to the top.
- **Phone back gesture:** closes the open sheet or the city page or inbox, instead of leaving the
  app.
- **Sheets** (profile, booking, sort) slide up from the bottom and close by tapping outside,
  pressing Escape, or using the back gesture. They stay inside the app's frame.
- **Pop-up messages** appear at the bottom for about 2.4 seconds, with a green tick for
  successes, and sit above the chat box on the Rizz AI tab.
- **Phone-first layout:** on a wide screen the app sits in a centred frame up to 430 points wide,
  on a warm background with a soft shadow.
- **Accessibility:**
  - Every button and image has a spoken label for screen readers, including full car names and
    why a button is disabled.
  - When a sheet opens, the cursor moves into it and the keyboard's Tab key stays inside it. The
    screen behind is hidden from screen readers.
  - Important messages (errors, confirmations, counts, page numbers) are announced as they
    appear.
  - Buttons are sized for easy tapping with a thumb.
  - All motion respects the "reduce motion" setting (F1).

---

### F11. Live Showroom Catalog & Staff Updates

**What it is.** The single, live list of cars that powers Explore, the booking form, My bookings
and Rizz AI recommendations.

**What staff can do (in the dealership's back office):** add new vehicles, change prices, and set
each car to **Available**, **Reserved** or **Sold**.

**What shoppers experience:**

- New cars appear first under "Recently added" and in the 10-newest rows.
- Price and availability changes appear on reload, or within moments of returning to the app (the
  catalog refreshes when the shopper comes back after more than 30 seconds).
- A car marked Reserved or Sold immediately shows its badge and can't be booked.
- Rizz AI recommendations always show the catalog's current price and availability, not the
  advisor's memory.

**Catalog today (from the verified business context):** **50 vehicles**, 2025 and 2026 Indian
models across **Petrol, Diesel, CNG, Hybrid and Electric**, in Chandigarh, Mohali and Panchkula.

**What each car record holds (and what the shopper's device may see):** make, model, variant,
year, price in rupees, fuel type, transmission, body type, seats, fuel efficiency, electric range, city,
sector, availability, colour, a short description, a photo and the date it was added, plus a
reference number. Internal data, such as the AI's search data and owner reviews, never leaves the
dealership's systems (Section 6).

---

## 4. Business Rules & Limits at a Glance

| Area              | Rule                                  | Value                                                                             |
| ----------------- | ------------------------------------- | --------------------------------------------------------------------------------- |
| Cities            | Cities served                         | Chandigarh, Mohali, Panchkula                                                     |
| Showroom          | Newest cars per city row ("All" view) | 10                                                                                |
| Showroom          | Cars per page (city list)             | 12                                                                                |
| Showroom          | Sort options                          | Recently added (default), Price low→high, Price high→low, Year newest             |
| Showroom          | Catalog refresh                       | On reload, or on return after 30 seconds away                                     |
| Motion            | Card entrance                         | 0.4 s per card, 0.045 s apart, never more than 0.3 s wait; off with reduce motion |
| Cards             | Price format                          | ₹x.xx Lakh (2 decimals); full ₹ figure on hover (Indian grouping)                 |
| Cards             | Summary line                          | Year · Fuel · Transmission                                                        |
| Cards             | Bookable statuses                     | Available only (not Reserved or Sold)                                             |
| Sign-in           | Password minimum                      | 6 characters                                                                      |
| Sign-in           | Name maximum                          | 60 characters                                                                     |
| Sign-in           | Email ending                          | At least 2 letters after the last dot                                             |
| Booking           | Date window                           | Today to 60 days ahead (default: tomorrow)                                        |
| Booking           | Phone                                 | 10 to 13 digits, optional +, spaces or dashes (up to 20 characters typed)         |
| Booking           | Name on booking                       | Required, up to 80 characters typed                                               |
| Booking           | Showroom                              | Chandigarh, Mohali or Panchkula (defaults to the car's city)                      |
| Booking           | Status when created                   | Confirmed                                                                         |
| Booking           | Hand-off after sign-in                | Booking form opens about 0.3 s after the sign-in sheet closes                     |
| Rizz AI           | Context sent with each question       | Last 8 messages, each up to 2,000 characters                                      |
| Rizz AI           | Answer time limit                     | 60 seconds                                                                        |
| Rizz AI           | Voice language                        | Indian English                                                                    |
| First-visit guide | Delay before showing                  | 1.5 seconds                                                                       |
| First-visit guide | Times shown                           | Once per device                                                                   |
| Messages          | Pop-up message length                 | About 2.4 seconds                                                                 |
| Profile           | "Saved" confirmation                  | About 1.6 seconds                                                                 |
| Layout            | App frame width on large screens      | Up to 430 points                                                                  |

---

## 5. Dealership Policy Knowledge Base

Rizz AI answers rule questions from **four official policy guides**. The guides are kept in the
dealership's secure systems, readable by the advisor but **not** downloadable by visitors. The
figures below are the verified business rules the advisor quotes.

### 5.1 Financing & Loans

| Rule                      | Detail                                          |
| ------------------------- | ----------------------------------------------- |
| Minimum down payment      | **15%** for Petrol, Diesel, CNG and Hybrid cars |
| Minimum down payment (EV) | **10%** for electric cars                       |
| Interest rate             | Tiered by the buyer's **CIBIL credit score**    |
| Green discount            | **0.25%** lower interest rate on electric cars  |
| Paying off early          | Follows the lending bank's foreclosure terms    |

### 5.2 Test Drives & Booking Tokens

| Rule                   | Detail                                                                                        |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| Test drives            | **Free**, on **Available** cars only                                                          |
| Reserved or Sold cars  | Waitlist rules apply (the app disables booking for these cars; Rizz AI explains the waitlist) |
| Booking token          | **₹10,000 to ₹25,000**, refundable on this schedule:                                          |
| Refund within 7 days   | **100%**                                                                                      |
| Refund on days 8 to 14 | **50%**                                                                                       |
| After 14 days          | **Non-refundable**                                                                            |

### 5.3 Warranty & Returns

| Rule                         | Detail                                                                |
| ---------------------------- | --------------------------------------------------------------------- |
| Standard warranty            | **3 years or 1,00,000 km**                                            |
| Electric battery warranty    | **8 years or 1,60,000 km**                                            |
| Roadside assistance          | **2 years**                                                           |
| Exchange window              | **7 days or 300 km**                                                  |
| Refunds                      | **No cash refunds**: returns are exchanges only                       |
| After permanent registration | **₹35,000 deduction** once permanent RTO registration has been issued |

### 5.4 Trade-In & Exchange

| Rule            | Detail                                                                |
| --------------- | --------------------------------------------------------------------- |
| Eligible cars   | Private (white-plate) cars up to **10 years old** and **1,20,000 km** |
| Inspection      | **150-point** inspection                                              |
| Valuation quote | Locked for **7 days**                                                 |
| Exchange bonus  | **₹20,000 to ₹35,000**                                                |

> **How these reach the shopper:** when an answer relies on a guide, Rizz AI lists it under
> **Sources**, so the shopper can see where the rule came from.

---

## 6. Privacy, Trust & Safety

### Built-in Privacy & Access Rules

The dealership's systems enforce who can see and change what. The app also checks first, but the
dealership's systems always have the final say.

| Information                    | Who can see it                                                   | Who can change it                                                                |
| ------------------------------ | ---------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Car catalog (approved details) | Everyone, without signing in                                     | Dealership staff only                                                            |
| Test-drive bookings            | Only the customer who made them                                  | Only that customer, and only the date, showroom and status                       |
| Policy guides                  | The Rizz AI advisor only (shoppers see answers and source names) | Dealership staff only                                                            |
| Customer account               | The customer                                                     | The customer (name); only the customer can delete their own account and bookings |

### What we never send to a shopper's device

- **Only 19 approved car details** ever reach a shopper's device (listed in F11). The app never
  asks for "everything" about a car.
- Three internal fields **never** leave the dealership's systems: the AI's internal search data,
  a duplicate-check fingerprint, and **owner reviews**.
- Bookings show only the few car details needed to label them (name, year, variant, city, photo).

### Keys and access

- The app only ever carries the **public visitor key**, which allows browsing and nothing more.
  It **refuses to start** if someone mistakenly configures it with a staff master key.
- Signed-in customers' questions to Rizz AI carry their verified identity; guests use the public
  visitor key.
- Account deletion only ever deletes the person who is signed in, never anyone else, and is only
  open to signed-in customers.

### Honest, safe messaging

- Messages written for customers are shown as written. Anything unexpected shows a friendly
  fallback such as "Something went wrong. Please try again.", **never technical details**.
- Rizz AI answers are shown as plain text with simple formatting, so an answer can't run anything
  or alter the page.
- Sources make policy answers checkable.

---

## 7. Quality: 53 Automated Quality Checks

The product has **53 automated quality checks** that prove the key shopper and booking rules still
work: the **49** that existed before the December clean-up, plus **4** added during it. A single
"check" command runs all 53 together with a consistency check, a formatting check and a full
build of the app. Today this is run by hand before shipping; nothing runs it automatically yet
(see Section 9).

| Journey area              | Checks | What they prove                                                                                                                                                                                                                                                                                                                                 |
| ------------------------- | -----: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in & accounts        |     11 | Right password signs in without creating anything; new emails create an account; wrong passwords are recognised two different ways; network problems never create accounts; email confirmation settings are handled; email and 6-character password checked first; names saved; account deletion works and failures keep the customer signed in |
| Booking rules             |      7 | Dates are real calendar days in the shopper's own time zone; bookings are cleaned and checked; only date, showroom and status can change; the 60-day window and its message; dates read naturally; showrooms are the three cities                                                                                                               |
| Prices, names & card text |      8 | ₹ Lakh and full-rupee formats; correct efficiency units per fuel; names; page numbering; stable sort order; phone numbers; the one-line summary; locations never repeat the city                                                                                                                                                                |
| Live Showroom Catalog     |      6 | Only the 19 approved details are ever requested; city filtering, newest-first order and paging; "All" has no city filter; price sorts keep a stable order; errors become friendly messages; a page past the end is just empty; bookings and AI picks ask only for what they need                                                                |
| Rizz AI advisor           |      9 | Correct identity sent for guests and customers; only the last messages sent, failed ones left out; question plus context sent; replies, sources and cars read correctly; recommended cars come from the live catalog in the advisor's order; still shown if the catalog check fails; friendly errors; 60-second time limit                      |
| Answer formatting         |      3 | Bold text, paragraphs and lists; stray symbols stay as typed; headings shown as plain text                                                                                                                                                                                                                                                      |
| Error messages            |      2 | Customer-written messages are shown; anything else shows a friendly fallback, never internal details                                                                                                                                                                                                                                            |
| First-visit guide         |      3 | Shown once to brand-new visitors; never to existing users; works even if the browser blocks memory                                                                                                                                                                                                                                              |
| Card entrance motion      |      2 | 45 thousandths-of-a-second stagger, capped at 0.3 s; odd inputs never break it                                                                                                                                                                                                                                                                  |
| Test-drive updates        |      2 | Each update type's wording; "time ago" labels                                                                                                                                                                                                                                                                                                   |
| **Total**                 | **53** |                                                                                                                                                                                                                                                                                                                                                 |

**Also part of the "check" command:** a consistency check on the whole product for common
mistakes, accessibility issues and unsafe patterns.

**One-off visual comparison (December clean-up):** **46 screens** were photographed before and
after the clean-up and compared dot by dot. They covered browsing, sorting, paging, sign-in,
booking (including form mistakes), rescheduling, cancelling, profile editing, account deletion,
Rizz AI (with sources, cars and errors), loading, empty and error screens, the first-visit guide
and the wide-screen layout. Every request the app sent was compared as well. This comparison is
not yet a saved, repeatable check (see Section 9).

---

## 8. How We Measure Success

The product doesn't record usage statistics yet (Section 9). These are the **proposed** measures,
tied to the business goals in Section 1. Targets are to be agreed.

| Goal                         | Measure                                                                                                                       |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Browsing becomes test drives | Share of visitors who tap **Book Test Drive**; share of booking forms that are confirmed                                      |
| Easy sign-in                 | Share of sign-in attempts that finish; share of new accounts that add a name                                                  |
| Self-service bookings        | Reschedules and cancellations done in the app instead of by phone                                                             |
| Fast, reliable answers       | Share of Rizz AI questions answered without an error; time to answer (hard limit 60 s)                                        |
| Trustworthy answers          | Share of policy answers that show a source; spot-checked accuracy of prices and policy figures against the catalog and guides |
| AI drives bookings           | Bookings started from a Rizz AI recommendation                                                                                |
| Catalog freshness            | Time from a staff edit to shoppers seeing it (today: on reload or after 30 seconds away)                                      |
| Product quality              | All 53 checks passing on every change (and, once saved, a clean screen comparison)                                            |

**Proposed answer-quality review for Rizz AI:** regularly ask a fixed set of real shopper
questions and check that:

1. prices and availability match the live catalog;
2. policy figures match the guides (for example 15% / 10% down payment, the 7 / 14-day token
   refund steps, 3-year / 1,00,000 km warranty);
3. the right guide is cited;
4. off-topic questions are politely declined;
5. no car or price is made up.

---

## 9. Not Built Yet, Known Gaps & Recommendations

| Item                                      | Today                                                                                                                                | Recommendation                                                                                     |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| **Cancelling removes the booking record** | "Cancel" deletes the booking; nothing is kept as "Cancelled"                                                                         | Keep a Cancelled record instead, for history, staff follow-up and accurate cancellation rates      |
| **Test-drive updates inbox**              | Screen and wording built; no real updates arrive                                                                                     | Connect it to booking changes (booked, rescheduled, cancelled)                                     |
| **Waitlist for Reserved / Sold cars**     | Booking is disabled; Rizz AI can explain the waitlist policy                                                                         | Add "Join waitlist" so interest isn't lost                                                         |
| **Booking-token payments**                | Token rules are explained by Rizz AI only; no payments in the app                                                                    | Decide whether tokens should be paid in the app                                                    |
| **Time slots**                            | Customers pick a date; the showroom calls to agree a time                                                                            | Consider showing available time slots per showroom                                                 |
| **Duplicate bookings**                    | Nothing stops two bookings for the same car and date                                                                                 | Warn when a customer already has a booking for that car                                            |
| **Car detail view**                       | Cards show essentials only; efficiency, body type, seats, colour and description aren't shown anywhere                               | Add a detail screen using the ready-made efficiency rule (F2)                                      |
| **Staff tools**                           | Staff update cars in back-office tools; no staff screen in the app                                                                   | Fine for now; consider a simple staff view if non-technical staff need it                          |
| **Google sign-in**                        | Built, hidden                                                                                                                        | Switch on once it is enabled for the dealership                                                    |
| **Account deletion setup**                | Needs a one-time back-office setup step                                                                                              | Confirm it is done for the live site                                                               |
| **Usage measurement**                     | No usage statistics are recorded                                                                                                     | Add privacy-friendly measurement for the measures in Section 8                                     |
| **Chat history**                          | Lost on reload; not saved to the account                                                                                             | Consider saving conversations for signed-in customers                                              |
| **First-visit guide wording**             | The guide card describes Rizz AI with a technical acronym most shoppers won't know                                                   | Reword in plain language, such as "the AI buying advisor behind this app"                          |
| **Automatic quality gate**                | The 53 checks are run by hand; the 46-screen comparison was a one-off                                                                | Run the checks automatically on every change, and save the screen comparison as a repeatable check |
| **Email confirmation**                    | Sign-up assumes new accounts don't need to confirm their email; if that setting is switched on, sign-up reports a connection problem | Keep it off, or add an "check your inbox" step                                                     |
| **Languages**                             | English only (voice input understands Indian English)                                                                                | Consider Hindi and Punjabi                                                                         |

---

## 10. Open Questions & Next Steps

1. **Cancellation records:** keep cancelled bookings visible to the customer and staff, or remove
   them as today?
2. **Wrong-password clarity vs privacy:** accept the less precise wrong-password message, or add a
   separate "Forgot password" flow?
3. **Waitlist and tokens:** should shoppers join waitlists and pay booking tokens inside the app?
4. **Success targets:** agree numeric targets for the measures in Section 8.
5. **AI answer review:** who owns the regular answer-quality review, and how often?
6. **Notifications:** in-app only, or also SMS or WhatsApp for test-drive updates?

---

## Appendix A: Glossary

| Term                                | Plain meaning                                                                                                  |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Tricity**                         | The three neighbouring cities of Chandigarh, Mohali and Panchkula                                              |
| **Lakh**                            | One hundred thousand rupees. ₹14.52 Lakh = ₹14,52,000                                                          |
| **Live Showroom Catalog**           | The single, always-current list of cars that staff update and shoppers see                                     |
| **Smart Dual-Source AI Engine**     | How Rizz AI answers: live stock data plus the official policy guides                                           |
| **Built-in Privacy & Access Rules** | Rules in the dealership's systems that let anyone browse cars while keeping bookings and policy guides private |
| **Available / Reserved / Sold**     | A car's availability. Only Available cars can be booked for a test drive                                       |
| **Booking token**                   | A refundable deposit (₹10,000 to ₹25,000) that holds a car                                                     |
| **CIBIL score**                     | An Indian credit score that sets the loan interest rate                                                        |
| **RTO registration**                | Official vehicle registration with the Regional Transport Office                                               |
| **White-plate car**                 | A privately owned (non-commercial) car                                                                         |
| **Sheet**                           | A panel that slides up from the bottom of the screen (profile, booking, sort)                                  |
| **Reduce motion**                   | A phone or computer setting for people sensitive to movement on screen; the app turns animations off           |
| **Automated quality checks**        | Checks that run automatically before each release to prove features still work                                 |

---

## Appendix B: Every Message a Shopper Can See

### Showroom

| When                         | Message                                                                                             |
| ---------------------------- | --------------------------------------------------------------------------------------------------- |
| Cars failed to load          | "Couldn't load cars" · "Check your connection and try again." · **Try again**                       |
| A city has no cars (row)     | "No cars in [city] right now. New cars are added regularly."                                        |
| A city has no cars (list)    | "No cars in [city] right now" · "New cars are added regularly. Check another city in the meantime." |
| Reserved / Sold button hover | "This car is reserved" / "This car is sold"                                                         |

### Sign-in and profile

| When                         | Message                                                                                  |
| ---------------------------- | ---------------------------------------------------------------------------------------- |
| Bad email                    | "Enter a valid email address, like name@example.com."                                    |
| No password                  | "Enter a password."                                                                      |
| Short password               | "Use at least 6 characters."                                                             |
| Wrong password               | "Incorrect password for this account. Please try again."                                 |
| Too many attempts            | "Too many attempts. Please wait a moment and try again."                                 |
| Weak password (service rule) | "Choose a stronger password (at least 6 characters)."                                    |
| No connection                | "Couldn't reach Tricity Auto. Check your connection and try again."                      |
| Returning customer           | "Welcome back, [first name]"                                                             |
| New account                  | "Your account is ready. Welcome to Tricity Auto!" · then "All set" ✓ after adding a name |
| Name prompt                  | "Add your name so the dealer knows who's coming for the test drive."                     |
| Bad name                     | "Enter your name (up to 60 characters)."                                                 |
| Name saved                   | "Saved" ✓                                                                                |
| Signed out                   | "Signed out"                                                                             |
| Account deleted              | "Account deleted" ✓                                                                      |
| Deletion not set up          | "Account deletion isn't set up yet. Please try again later."                             |
| Deletion failed              | "Couldn't delete your account. Please try again."                                        |
| Signed-in check failed       | "Please sign in again."                                                                  |
| Anything unexpected          | "Something went wrong. Please try again."                                                |

### Booking and My bookings

| When                        | Message                                                                             |
| --------------------------- | ----------------------------------------------------------------------------------- |
| Name missing                | "Enter your name."                                                                  |
| Phone invalid               | "Enter a valid phone number, like 98765 43210."                                     |
| Date outside window         | "Choose a date between today and the next 60 days."                                 |
| Booking failed              | "Something went wrong with your booking. Please try again."                         |
| Booked                      | "Test drive booked for [date]" ✓                                                    |
| Rescheduled                 | "Rescheduled to [date], [city]"                                                     |
| Cancelled                   | "Test drive for [car] cancelled"                                                    |
| Removed (already cancelled) | "Booking removed"                                                                   |
| Booking not found           | "We couldn't find that booking."                                                    |
| Not signed in               | "Please sign in to manage your bookings."                                           |
| Bookings failed to load     | "Couldn't load your bookings. Check your connection and try again." · **Try again** |
| No bookings                 | "No test drives yet" · "Tap "Book Test Drive" on any available car to book one."    |

### Rizz AI

See the error and voice tables in F6.

### Test-drive updates inbox

| When        | Message                                                                                                                          |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Empty inbox | "No notifications yet" · "When you book a test drive, updates about it (confirmed, rescheduled or cancelled) will show up here." |
