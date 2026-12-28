# SmartBudget logo

`mark.js` holds the logo geometry (1024 × 1024 grid); `render.js` exports every icon PNG.
The same shapes are drawn in the app by `src/components/logo.tsx` — keep both in sync.

Regenerate the PNGs (from a temp folder, not inside the app):

```bash
npm install @resvg/resvg-js@2.6.2
node render.js out   # then copy out/*.png to assets/images/
```

Colors: navy `#1E2A4A`, green `#3FC99A` (dark `#2FA97F`), yellow `#FFC83D`.
