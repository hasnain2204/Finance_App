# PWS Finance — Personal Wallet & Spending

An offline-first personal finance, budgeting, analytics, and notes application built for **Web / PWA** and **Android (Capacitor)**, backed by **Supabase** cloud sync and **Cloudflare Workers** static hosting.

## Key Features
- **Offline-First Persistence:** Dexie.js (IndexedDB) on Web/PWA and `@capacitor-community/sqlite` on Android native.
- **Expense & Budget Management:** Monthly & custom-duration budgets, real-time banking-style available balance, daily pace & safe-limit velocity.
- **Search & Analytics:** Instant transaction search and entry/category filters, financial health score, category drill-down, weekday/weekend split, and spending surge alerts.
- **Multi-Currency & Themes:** 15 supported currencies (`PKR`, `USD`, `AED`, `SAR`, `EUR`, `GBP`, `INR`, etc.) with Light, Dark, and System Adaptive themes.
- **Encrypted Cloud Sync (Opt-In):** Supabase Auth + RLS + compare-and-swap idempotent RPC sync (`pws_sync_preview`, `pws_sync_pull`, `pws_sync_apply`).
- **Exports & Backups:** Branded PDF financial statements, full JSON backup/restore (with migration verification), and CSV ledger export.
- **Notes & Privacy Lock:** Tiptap rich text notes, SketchPad, trash recovery, 6-digit PBKDF2 PIN lock, and Android biometrics.

## Quick Setup
```bash
npm install
cp .env.example .env.local
# Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local
npm test
npm run build
```

## Deployment
- **Cloudflare Workers:** `npx wrangler deploy` (configured via `wrangler.json` serving `./dist`)
- **Supabase Migrations:** Apply SQL files in `supabase/migrations/` in chronological order.
- **Android Build:** `npm run build && npx cap sync android`
