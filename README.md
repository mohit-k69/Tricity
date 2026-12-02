# rizz ai

Mobile-first web app for exploring cars across the Tricity — Chandigarh, Panchkula and Mohali.

## Features
- **Explore**: notifications and profile buttons, location filter pills, one carousel per city. The arrow on each city expands it into a full 2-column grid.
- **Wishlist**: save cars with the heart; grouped into SUVs / Sedans / City Cars with category filters. Saved in the browser (`localStorage`).
- **Rizz AI**: chat assistant with suggestions and voice input (Web Speech API: Chrome, Edge and Safari; not Firefox). Replies currently come from a local rule-based responder (`src/utils/rizzReplies.ts`), not a real AI model.
- Screens slide in the direction of travel when switching tabs (respects "reduce motion").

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
