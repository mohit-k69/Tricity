# Tricity Auto

Mobile-first web app for buying a car in the Tricity (Chandigarh, Panchkula and Mohali), built to showcase **Rizz AI**, a RAG assistant. Two tabs: **Explore** (browse listings) and **Rizz AI** (ask about cars and dealer policies).

## Features

- **Explore**: live inventory from Supabase `public.cars`. Notifications (left) and profile (right) buttons, location filter pills. "All" shows one carousel per city (its 10 newest cars); picking a city shows its full inventory as a sortable, paginated list (12 per page). Tapping a city's heading or arrow opens the same list as its own page; the back arrow (or the phone's back gesture) returns. Loading skeletons, an error state with "Try again", and an empty state.
- **Cards** show only the essentials: photo (`image_url`, lazy-loaded, grey placeholder when missing or broken; "Reserved" / "Sold" badge), make & model with the price as `₹14.52 Lakh` (full `₹14,52,000` on hover), one line of `Year · Fuel · Transmission`, and a **Book Test Drive** button (muted and disabled for reserved / sold cars). Carousel and list cards use the same content.
- **Motion**: whenever the city, sort or page changes, the cards fade in top to bottom (400ms, 45ms stagger capped at 300ms; off with "reduce motion").
- **Sort**: Recently added (default), price low→high / high→low, year newest first. Sorting, city filtering and paging all run in Postgres. The choice is remembered across cities for the session.
- **Profile**: the top-right button opens a bottom sheet. Guests continue with email: the email + password step both signs in and signs up (a known email signs in, a new email creates the account). Signed-in users see Name (editable), Email, **My bookings**, Sign out and Delete account; the button shows their initials.
- **Test drives**: "Book Test Drive" asks guests to sign in first, then opens the booking form (name prefilled, phone, showroom city defaulting to the car's city, preferred date). **My bookings** (in Profile) lists each booking with car, date, showroom and status, and lets the user reschedule or cancel.
- **Notifications**: test-drive updates only (booked, rescheduled, cancelled). Empty until bookings are connected.
- **Demand tags**: "Most searched" / "Most booked" on a few listings (sample values; meant to come from real search and booking counts).
- **Rizz AI**: chat with the Supabase Edge Function `chat` (`POST ${VITE_SUPABASE_URL}/functions/v1/chat`). Each question is sent with the last 8 messages as context, `apikey` = the publishable key, and `Authorization: Bearer` = the signed-in user's access token (the publishable key for guests). Replies show light formatting (paragraphs, lists, bold), **Sources** badges for policy citations, and recommended cars as the same compact cards as Explore (refreshed from `public.cars`, with a working Book Test Drive). A typing indicator shows while waiting; failures show an inline "Try again". Suggestion chips send their question straight away; voice input uses the Web Speech API (Chrome, Edge and Safari; not Firefox).
- **First-visit guide**: about 1.5s after a first visit, a light blur covers the app except the Rizz AI tab, with a hand pointing to it. Shown once; returning or signed-in users never see it.
- **Motion**: screens slide side by side like pages (`SlideStack`), both between tabs and into city lists / notifications. Respects "reduce motion".

Auth is Supabase Auth (email + password) via `src/services/authService.ts` and `src/context/AuthContext.tsx`.

Inventory is read with React Query (`src/hooks/useCars.ts` → `src/api/cars.ts` → `src/services/carsService.ts`): 30s stale time and refetch on tab focus, so cars added, repriced or marked reserved / sold in Supabase show up on reload or when the tab regains focus. The browser selects only the columns in `CAR_COLUMNS` (`src/types/car.ts`), never `*`, `embedding`, `content_hash` or `owner_reviews`. Bookings go through `src/api/bookings.ts`. The chat client is `src/services/chatService.ts` (wired up in `src/api/chat.ts`, state in `src/hooks/useRizzChat.ts`). It accepts the reply as `reply` / `answer` / `message` / `text`, citations as `citations` / `sources`, and cars as `cars` / `recommended_cars` / `recommendations` (full rows, partial rows or ids).

## Develop

Requires Node 22.18+.

```bash
npm install
npm run dev     # http://localhost:3000
npm run lint    # type-check
npm test        # unit tests (Node's built-in test runner)
npm run build
```
