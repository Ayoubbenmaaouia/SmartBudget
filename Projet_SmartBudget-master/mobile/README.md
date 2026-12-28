# SmartBudget — mobile (Expo)

> **Expo SDK 57** — pinned to match Expo Go on the App Store (supports SDK 57 only).
> Do not run `npx expo install expo@latest` / upgrade to SDK 58 until Expo Go supports it.

See the root `README.md` for how to run everything. Quick reference:

```bash
npm install
npx expo start          # scan the QR code with the iPhone camera (Expo Go)
npx expo install <pkg>  # always use this instead of npm install for libraries
npm run typecheck
npx expo-doctor
```

Structure:
- `src/app/` — screens (Expo Router: every file is a route)
- `src/components/` — reusable UI
- `src/lib/` — API client (`api.ts`), API URL (`config.ts`), secure token storage
- `src/context/` — React contexts (auth)
- `src/constants/theme.ts` — colors (incl. brand colors), spacing, fonts
