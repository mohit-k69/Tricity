# Tricity Auto

Mobile-first web app for buying a car in the Tricity (Chandigarh, Panchkula and Mohali): browse listings, save favourites, ask the Rizz AI assistant, and get test-drive updates.

## Features
- **Explore**: notifications (left) and profile (right) buttons, location filter pills, one carousel per city. Tapping a city's heading or arrow opens a list of only that city's cars; the back arrow (or the phone's back gesture) returns.
- **Notifications**: test-drive updates only (booked, rescheduled, cancelled). Empty until bookings are connected.
- **Demand tags**: "Most searched" / "Most booked" on a few listings (sample values; meant to come from real search and booking counts).
- **Wishlist**: save cars with the heart; grouped into SUVs / Sedans / City Cars with category filters. Saved in the browser (`localStorage`).
- **Rizz AI**: chat assistant with suggestions and voice input (Web Speech API: Chrome, Edge and Safari; not Firefox). Replies currently come from a local rule-based responder (`src/utils/rizzReplies.ts`), not a real AI model.
- **Motion**: screens slide side by side like pages (`SlideStack`), both between tabs and into city lists / notifications. Respects "reduce motion".

Vehicle data is currently a local sample set in `src/data/sampleVehicles.ts`.

## Develop
Requires Node 22.18+.

```bash
npm install
npm run dev     # http://localhost:3000
npm run lint    # type-check
npm test        # unit tests (Node's built-in test runner)
npm run build
```
