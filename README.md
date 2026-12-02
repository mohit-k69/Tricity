# Tricity Auto

Mobile-first web app for buying a car in the Tricity (Chandigarh, Panchkula and Mohali), built to showcase **Rizz AI**, a RAG assistant. Two tabs: **Explore** (browse listings) and **Rizz AI** (ask about cars and dealer policies).

## Features
- **Explore**: notifications (left) and profile (right) buttons, location filter pills. "All" shows one carousel per city; picking a city shows its full inventory as a sortable list. Tapping a city's heading or arrow opens the same list as its own page; the back arrow (or the phone's back gesture) returns.
- **Sort**: Recommended (demand first), price low→high / high→low, lowest km, newest first. The choice is remembered across cities for the session.
- **Profile**: the top-right button opens a bottom sheet. Guests get "Continue with Google" or "Continue with email". The email + password step both signs in and signs up: a known email signs in (password must match), a new email creates the account. Signed-in users see Name (editable), Email and Sign out; the button shows their initials.
- **Notifications**: test-drive updates only (booked, rescheduled, cancelled). Empty until bookings are connected.
- **Demand tags**: "Most searched" / "Most booked" on a few listings (sample values; meant to come from real search and booking counts).
- **Rizz AI**: chat assistant with suggestions and voice input (Web Speech API: Chrome, Edge and Safari; not Firefox). Replies currently come from a local rule-based responder (`src/utils/rizzReplies.ts`), not a real AI model.
- **First-visit guide**: about 1.5s after a first visit, a light blur covers the app except the Rizz AI tab, with a hand pointing to it. Shown once; returning or signed-in users never see it.
- **Motion**: screens slide side by side like pages (`SlideStack`), both between tabs and into city lists / notifications. Respects "reduce motion".

Auth goes through the `AuthService` interface in `src/services/authService.ts`. The current implementation is a **local development stand-in** (accounts in this browser's localStorage, not secure); replace `authService` with the backend implementation when it's ready.

Vehicle data is currently a local sample set in `src/data/sampleVehicles.ts` (year, km and owner values are placeholders until the real inventory is connected).

## Develop
Requires Node 22.18+.

```bash
npm install
npm run dev     # http://localhost:3000
npm run lint    # type-check
npm test        # unit tests (Node's built-in test runner)
npm run build
```
