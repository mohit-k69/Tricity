# Tricity Auto: project status and next steps

_Last updated: 3 Dec 2026, end of the frontend phase._

## Update: booking management in the Rizz chat (not deployed yet)

- "I want to reschedule my test drive" (or view / cancel / book) opens a
  booking panel in the conversation. Guests sign in there (email +
  password via `signInWithPassword`; never sign-up, never through the chat
  text); signed-in customers aren't asked again.
- The panel lists only the customer's own bookings (their session + RLS),
  asks which one, takes a new date and showroom, checks
  `test_drive_availability()`, and changes nothing until they confirm.
- The chat function never reads or writes bookings: it only returns a
  checked `booking_action` hint. Passwords never reach it or the model.
- New migration `20261203140000_booking_rules.sql`: one confirmed test drive
  per car per day, only available cars, within 60 days, max 5 upcoming per
  customer, only confirmed bookings can be changed, no re-assigning.
- No guest bookings without an account exist (the column is `NOT NULL`);
  the process for any future imports is in `docs/GUEST_BOOKINGS.md`.

## Update: in-chat sign-in with the known email; phone numbers removed

- Rizz's in-chat sign-in card shows the account email read-only (the
  signed-in user's, else the last account that signed in on this device,
  remembered in `localStorage` as `tricity-account-email-v1`: email only,
  never a password) and asks only for the password
  (`signInWithPassword({email, password})`). With no known account the
  customer types their email once; "Not you?" switches account.
- Sign-in is email + password only: phone numbers are refused as
  identifiers. The booking form, booking types, validation and services no
  longer collect, send or read a phone number (reads use an explicit column
  list without `customer_phone`).
- `20261203140000_booking_rules.sql` (not yet applied) no longer requires a
  phone: it makes the legacy `customer_phone` column optional and keeps
  historical values untouched.

## Update: chat v5 release prep (not deployed yet)

- `supabase/config.toml` pins `[functions.chat] verify_jwt = false` (guests
  use the publishable key), so every deploy keeps the same setting.
- The function protects itself instead: 64 KB body limit, signed-in callers
  verified with Supabase Auth, per-caller limits (8/min, 60/h, 200/day;
  guests keyed by a hashed IP) and a global 3000/day cap, all checked before
  any OpenRouter call; completions capped at 2000 tokens; generic errors.
- Rizz only reads inventory and policies. Test drives are booked through the
  app's booking sheet (row-level security), not in chat.
- Migrations are additive: a new `match_cars` overload and
  `chat_rate_limits`. The live function keeps working while they apply.
- Procedure, pre-flight checks and rollback: `docs/RELEASE_CHAT.md`.

## Update: live inventory and test-drive bookings

- **Explore runs on live `public.cars`** (React Query; `staleTime` 30s,
  refetch on tab focus). Only the 19 columns in `CAR_COLUMNS` are fetched;
  `embedding`, `content_hash` and `owner_reviews` never reach the browser.
  City filter, sort and `.range()` paging run in Postgres (`count: 'exact'`).
  Sort options are now Recently added / Price ↑ / Price ↓ / Year newest
  (km and demand sorts were dropped: the table has no such columns).
- **Cards** are decluttered to the essentials: photo (lazy, placeholder
  fallback, reserved / sold badge), make & model + `₹x.xx Lakh`, one
  `Year · Fuel · Transmission` line, and Book Test Drive (disabled for
  reserved / sold). No description or spec pills on the card face.
- City, sort and page changes re-key the list so cards fade in top to
  bottom (`animate-card-enter`, `utils/listMotion.ts`); reduce-motion aware.
- **"Continue with Google" is hidden**; email + password only.
- **Booking UI**: Book Test Drive → sign in if needed → booking sheet →
  `createBooking()`. Profile → **My bookings** → reschedule
  (`updateBooking`) or cancel (`deleteBooking`).
- **Rizz AI is live**: it calls the Edge Function `functions/v1/chat` with
  the question plus the last 8 messages, `apikey` and a Bearer token (user's
  access token, or the publishable key for guests). Replies render with
  source badges and recommended cars as the Explore compact card (live rows
  from `public.cars`, Book Test Drive gated by `requireAuth()`). Typing
  indicator; inline "Try again" on network / function errors. The local
  rule-based responder and sample cars were removed.

## Update: Rizz as a consultative advisor

- Rewrote the system prompt (`supabase/functions/chat/prompt.ts`): no fixed
  stages or compulsory follow-up question; one discovery question at a time,
  only for what the customer hasn't said; cards only when asked for or when
  enough is known; budget treated as a limit (asks for the new maximum when
  the customer says it's flexible); focuses on a chosen car; test drives go
  through the card's Book Test Drive button.
- The app sends 16 messages of history (was 8), and assistant turns carry a
  `[Cars shown: …]` note so Rizz knows which cards are on screen.
- At most 4 cards per reply; never a fallback to "all retrieved cars".
- Live scenario check: `npm run eval:rizz` (needs `OPENROUTER_API_KEY`;
  `ONLY=<text>` runs matching scenarios, `REPEAT=n` repeats them).

## Update: chat Edge Function and query router in the repo

- `supabase/functions/chat/` is the Rizz backend (Deno, OpenRouter). The
  model calls `search_cars` / `search_policies`; `router.ts` picks Keyword /
  SQL (no `semantic_query`: ILIKE + exact filters, cheapest first), Semantic
  or Hybrid (`match_cars` RPC: filters first, then cosine similarity), and
  `match_policy_chunks` for policies (top 4, cited by doc and section).
- Migration `20261203120000_match_cars_and_policy_chunks.sql` (re)creates the
  RPCs for the `vector(1536)` columns, service-role only.
- How it works, deploy steps and the prompt: `docs/RIZZ_SYSTEM_PROMPT.md`.

## Update: Rizz identity and card-first replies

- **Rizz introduces himself** on the empty chat screen as Tricity AutoHub's
  AI buying advisor (compares cars across the Tricity, explains financing /
  trade-in / warranty policies, books test drives).
- **Card-first replies**: when a reply has cars, the bubble shows a one-line
  opener, then the car cards, then the comparison and follow-up question,
  then sources (`assistantLayout()` in `utils/chatText.ts`). The service reads
  `lead_text` / `intro` (above the cards) and `follow_up` / `reply` (below);
  a single `reply` string is split after its first sentence.
- **System prompt** for the `chat` Edge Function: now in
  `supabase/functions/chat/prompt.ts`, shown in `docs/RIZZ_SYSTEM_PROMPT.md`.

The sections below describe the earlier frontend phase.

## What this is

**Tricity Auto** is a mobile-first web app for buying a used car in the Tricity
(Chandigarh, Panchkula, Mohali). It is a portfolio project for hiring managers:
the centrepiece is **Rizz AI**, a RAG assistant that answers questions about the
inventory and dealer policies.

- Repo: `mohit-k69/Tricity`, branch `main` (all work merged).
- Deployed on Vercel. Originally generated in Google AI Studio.
- Stack: React 19, TypeScript, Vite 8, Tailwind CSS v4, lucide-react. No backend yet.
- Commands: `npm install`, `npm run dev` (port 3000), `npm run lint` (tsc),
  `npm test` (Node's built-in test runner, 36 tests), `npm run build`. Node 22.18+.

## What is done (frontend, all on sample data)

### App shell and navigation

- **Two tabs only: Explore and Rizz AI.** The Wishlist tab and heart buttons
  were removed on purpose to keep the demo focused for hiring managers.
- Screens sit side by side on one sliding track (`SlideStack`): smooth
  page-turn motion between tabs and into pushed screens; each tab keeps its
  scroll and state. Respects "reduce motion".
- The page never scrolls; each screen scrolls inside its own panel.
  `MobileContainer` is a 430px app frame (soft edge on wide screens).
- The phone's back gesture works: it closes pushed screens and sheets
  instead of leaving the app.
- Brand: name **Tricity Auto**, colour **brown `#8b5a2b`** (token `brand`),
  font Plus Jakarta Sans.

### Explore tab

- Top bar: notifications (left), "Tricity Auto" wordmark, profile (right;
  shows initials when signed in).
- City pills: All / Chandigarh / Panchkula / Mohali.
  - **All**: one sideways carousel per city.
  - **One city**: that city's full inventory as a sortable vertical list.
- Tapping a city's heading/arrow pushes a **city list page** with a back arrow.
- **List cards**: image placeholder; name with the price opposite it;
  year · owners and location; chips for km / fuel / gearbox. Small cards show
  year · km · fuel.
- **Sort** (bottom sheet): Recommended (demand first), Price low→high,
  Price high→low, Lowest km, Newest first. Shared across cities for the
  session. Unknown values sort last; ties keep a fixed order.
- **Demand tags**: "Most searched" / "Most booked" on 4 of 15 cars (sample
  values, meant to come from real search and booking counts). Ratings,
  "Guest Favourite"/"Popular" badges and the "total" price label were removed.
- **Notifications** (bell): test-drive updates only (booked / rescheduled /
  cancelled). Empty state for now; message formatting is built
  (`utils/notificationText.ts`, `types/notification.ts`).

### Profile (bottom sheet with a domed top, kept inside the app frame)

- **Guests**: "Continue with Google", or email, then password.
  **One step does both sign-in and sign-up**: a known email signs in (the
  password must match), a new email creates the account. New email accounts
  stay on the profile to add a name.
- **Signed in**: avatar initials, editable Name (inline "Saved"), Email
  (read-only), Sign out.
- **Auth is real Supabase Auth** (email + password, confirmation off).
  `src/context/AuthContext.tsx` restores the session (`getSession` +
  `onAuthStateChange`) and exposes `signInOrSignUp`, `signOut`, and
  `requireAuth()` (opens the login modal when logged out; call it in any
  "Book Test Drive" / "My Bookings" handler). The flow lives in
  `src/services/authService.ts`: try sign-in; on invalid credentials try
  sign-up; "already registered" shows "Incorrect password for this account".
  Password minimum is 6. **"Continue with Google" is still in the UI but
  shows "not available yet"** until Google is enabled in Supabase.
- **Delete account** (Profile, signed in): "Delete account" opens an inline
  confirmation; confirming calls the Postgres function
  `public.delete_my_account()`, which deletes the user's bookings and their
  `auth.users` row (permanent), then the device is signed out. The function
  is in `supabase/migrations/20261203000000_delete_my_account.sql` and **must
  be run once in the Supabase SQL Editor** (it is not applied automatically);
  until then the app says "Account deletion isn't set up yet".
- After a **new** sign-up saves their name, the sheet closes and a toast with
  a green tick says "All set".
- **Bookings API** (`src/api/bookings.ts`, table `public.bookings`):
  `fetchMyBookings`, `createBooking`, `updateBooking`, `deleteBooking`.
  All require a session; RLS does the real enforcement. **No booking screen
  exists in the UI yet**, so nothing calls these.
- Config: `.env.local` (git-ignored) needs `VITE_SUPABASE_URL` and
  `VITE_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...` only). The client
  refuses to start with a secret/service_role key.

### Rizz AI tab

- ChatGPT/Claude-style chat: empty top, "How can I help you today?",
  4 suggestion chips, user bubbles on the right, assistant replies with a
  typing indicator, and car result rows.
- Composer with **voice input** (Web Speech API, en-IN; Chrome, Edge,
  Safari) via the mic in the right corner. Microphone permission is declared
  in `metadata.json` for AI Studio.
- **Replies are currently a local rule-based stand-in**:
  `generateRizzReply()` in `src/utils/rizzReplies.ts` parses city, sector,
  fuel, gearbox, body type and budget ("under 10 lakh") over the sample cars.
  It is NOT real AI or RAG yet.
- Chat state lives in `hooks/useRizzChat.ts` and survives tab switches.

### First-visit guide

- First visit only, about 1.5s after load, on the Explore home with nothing
  open: a light blur over the app except the Rizz AI tab (pulsing ring), a
  hand moving down to it, and a card ("Try Rizz AI" / "Not now").
- Shown once (remembered as soon as it appears). Never shown to existing users
  (signed in, has an account, earlier-version data) or to anyone who opens
  Rizz AI first. Logic is in `utils/firstVisitGuide.ts`.

### Data model (sample)

- `src/data/sampleVehicles.ts`: 15 cars, 5 per city.
- `VehicleListing` (`src/types/vehicle.ts`) fields: `id`, `name`, `city`,
  `area`, `fuel`, `transmission`, `priceAmount` ("₹12.45 L"), plus optional
  `year`, `kmDriven`, `owners`, `category` (SUV/Sedan/City) and `demandTag`.
  Year, km and owners are placeholder values.
- No images yet (grey placeholders).

## Where the backend plugs in

| Concern       | Replace / implement                                                                            | UI already done                 |
| ------------- | ---------------------------------------------------------------------------------------------- | ------------------------------- |
| Inventory     | `src/data/sampleVehicles.ts` → fetch from backend; map to `VehicleListing`                     | Cards, lists, sort, city filter |
| Car photos    | Add an image URL field to `VehicleListing`; render it in `VehicleCard` (placeholder div today) | Card layout                     |
| Auth          | Done (Supabase), see above                                                                     | Profile sheet                   |
| Rizz AI       | Replace `generateRizzReply()` with a call to the RAG backend (ideally streaming)               | Chat, voice, result rows        |
| Notifications | Feed `TestDriveNotification[]` from the bookings table (`NO_NOTIFICATIONS` in `App.tsx`)       | Inbox UI                        |

## Next steps (decided for the next session)

1. **Backend integration**: connect the app to the backend (Supabase is the
   likely choice; a `bookings` table already exists there).
2. **Connect the inventory**: load the owner's prepared inventory (car
   details plus policies) into the app in place of the sample data.
3. **Add pictures** to every card (list, carousel, chat rows).
4. **Real Rizz AI (RAG)**:
   - Retrieval: vector search, keyword search, **hybrid search**, and
     re-ranking if needed.
   - Context engineering: what is retrieved, how chunks are built, and how
     results reach the model.
   - Prompt engineering and a written **system prompt**.
   - **Guardrails**: stay on cars and policies, no made-up prices or cars,
     cite the source listing or policy, and handle out-of-scope questions.
   - Keep the API key server-side (never in the browser).

### Bring to the next session

- The inventory file or table and its columns; where the policy documents live.
- Where the car photos are stored (Supabase Storage, a CDN, or URLs in the data).
- Supabase project URL; the chosen LLM and embedding model.
- API keys go through the environment's secure credential form, **not pasted
  into chat**.

### Known decisions and caveats

- Supabase does not reveal whether an email exists, so the one-step auth
  becomes "try sign-in, else sign-up". Wrong-password feedback is then less
  precise (a security vs clarity trade-off to decide).
- Google sign-in may be blocked inside AI Studio's preview iframe; test it on
  the Vercel deployment.
- The guide card calls Rizz AI "the RAG assistant", so connect real RAG before
  sharing the link with hiring managers.

## Update: hybrid retrieval and RAG evaluation

- **Audit:** cars had SQL filters followed by vector ranking. Policies were
  vector-only. There was no full-text search, fusion or reranker anywhere.
- **Now:** `match_cars_hybrid` and `match_policy_chunks_hybrid` (migration
  `20261203150000`, additive) fuse PostgreSQL full-text search and pgvector
  with Reciprocal Rank Fusion. Car filters still run first, so hard
  constraints are never overridden. If embedding fails, policy search falls
  back to full-text alone.
- **Measured** on a local copy of production data (44 judged queries,
  `npm run eval:retrieval`), nDCG@5 before → after:
  - policies 0.961 → 0.990 (holdout 0.870 → 0.978);
  - cars 0.741 → 0.823 (holdout 0.642 → 0.777);
  - 0 hard-constraint violations.

  An LLM reranker improved cars further but was not shipped (7.5 s per
  call).

- **Advisor:** `npm run eval:advisor` passes 8 grounding, citation,
  missing-information, history and recommendation scenarios on real data.
  One prompt rule was added after it found an irrelevant citation on a "not
  covered" answer.
- Details, dataset, examples and manual tests: `docs/RAG_EVALUATION.md`.
