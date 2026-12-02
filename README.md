# rizz ai

Mobile-first web app for exploring cars across the Tricity — Chandigarh, Panchkula and Mohali.

## Features
- **Explore** — search (car, area, city, fuel, gearbox), location filter pills, one carousel per city.
- **Wishlist** — save cars with the heart; grouped into SUVs / Sedans / City Cars with category filters. Saved in the browser (`localStorage`).
- **Rizz AI** — assistant tab (coming soon).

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
