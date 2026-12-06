<div align="center">
  <img src="docs/assets/banner.svg" alt="PFA — Personal Finance App banner" width="100%" />

  <br /><br />

  <h1>PFA — Personal Finance App</h1>
  <p>
    <strong>An offline-first personal finance, budgeting velocity, and encrypted notes app built for Web PWA and Android, powered by React 19, Dexie/SQLite, Supabase RLS, and Cloudflare Workers.</strong>
  </p>

  <p>
    <a href="https://pws-finance.pashadev804.workers.dev">
      <img src="https://img.shields.io/badge/Live_Demo-Cloudflare_Workers-17634f?style=for-the-badge&logo=cloudflare&logoColor=white" alt="Live Demo on Cloudflare Workers" />
    </a>
    <img src="https://img.shields.io/badge/Version-2.0.0-0d493b?style=for-the-badge" alt="Version 2.0.0" />
    <img src="https://img.shields.io/badge/Tests-155%2F155_Passing-15803d?style=for-the-badge&logo=vitest&logoColor=white" alt="155/155 Vitest Tests Passing" />
    <img src="https://img.shields.io/badge/React-19.3-115e59?style=for-the-badge&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/Supabase-Postgres_%2B_RLS-166534?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase RLS" />
    <img src="https://img.shields.io/badge/Android-Capacitor_8-1e3a8a?style=for-the-badge&logo=android&logoColor=white" alt="Android Capacitor 8" />
  </p>

  <p>
    <a href="https://pws-finance.pashadev804.workers.dev">Launch Live App</a> &nbsp;·&nbsp;
    <a href="#-visual-showcase">Visual Showcase</a> &nbsp;·&nbsp;
    <a href="#-system-architecture">Architecture</a> &nbsp;·&nbsp;
    <a href="#-offline-first-sync-lifecycle">Sync Engine</a> &nbsp;·&nbsp;
    <a href="#-core-capabilities">Features</a> &nbsp;·&nbsp;
    <a href="#-quick-start">Quick Start</a>
  </p>
</div>

---

## 📱 Visual Showcase

> **Zero-flicker mobile-first UI** with exact integer-paisa financial math, smooth Bezier cash-flow trends, sticky hysteresis summary dock, and hairline-separated analytical rows across Light & Dark themes.

<table>
  <tr>
    <td align="center" width="20%">
      <strong>Onboarding &amp; Auth</strong><br />
      <sub>Instant Email + Password or Verification Link</sub><br /><br />
      <img src="docs/screenshots/onboarding.png" alt="PFA onboarding and authentication" width="220" />
    </td>
    <td align="center" width="20%">
      <strong>Home Dashboard</strong><br />
      <sub>Available Balance &amp; Daily Pace Velocity</sub><br /><br />
      <img src="docs/screenshots/home-dashboard.png" alt="PFA Home Dashboard" width="220" />
    </td>
    <td align="center" width="20%">
      <strong>Weekly Curve &amp; Dock</strong><br />
      <sub>Smooth Bezier Trends &amp; Pinned Scroll Dock</sub><br /><br />
      <img src="docs/screenshots/weekly-chart-dock.png" alt="Weekly Trend Chart and Pinned Summary Dock" width="220" />
    </td>
    <td align="center" width="20%">
      <strong>Transactions</strong><br />
      <sub>Search, Entry Pills &amp; Tactile Row States</sub><br /><br />
      <img src="docs/screenshots/transactions.png" alt="Transactions Search and Ledger" width="220" />
    </td>
    <td align="center" width="20%">
      <strong>Analytics Engine</strong><br />
      <sub>Health Score, Surge Alerts &amp; Donut Drill-Down</sub><br /><br />
      <img src="docs/screenshots/analytics.png" alt="Analytics Screen" width="220" />
    </td>
  </tr>
</table>

---

## 🏗️ System Architecture

```mermaid
flowchart LR
  subgraph Client["Client Runtime (Web PWA & Android)"]
    UI["React 19 + Motion UI\nHome · Transactions · Analytics · Notes"]
    Vault["Local Vault (0ms Latency)\nDexie IndexedDB (Web) / SQLite (Android)"]
    Outbox["Sync Outbox & Conflict Queue\nInteger-Paisa Wire Contracts"]
  end

  subgraph Edge["Global Delivery"]
    CF["Cloudflare Workers Edge\n30 Precached PWA Entries · SPA Routing"]
  end

  subgraph Cloud["Supabase Cloud Backend"]
    Auth["GoTrue Auth v2.199.0\nEmail + Password · Magic Link"]
    RPC["Postgres RPC Layer\npws_sync_preview · pull · apply"]
    PG[("Postgres + Strict RLS\n6 Synced Tables · auth.uid() Isolation")]
  end

  CF -->|HTTPS Assets & SW| UI
  UI -->|Instant Read / Write| Vault
  Vault -->|Queue Mutation| Outbox
  UI <-->|Session & JWT| Auth
  Outbox -->|2s Debounced / Pagehide Flush| RPC
  Auth -->|Verified JWT| RPC
  RPC <-->|Compare-and-Swap Merge| PG
```

---

## 🔄 Offline-First Sync Lifecycle

PFA works **100% offline first**. Local expenses, budgets, and categories always commit immediately to device storage, then synchronize deterministically in foreign-key-safe parent-before-child order whenever a cloud account is connected and online:

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant App as React UI + Repository
  participant Local as IndexedDB / SQLite + syncOutbox
  participant Sync as useFinanceSync (2s / Pagehide)
  participant Cloud as Supabase RPC & RLS Postgres

  User->>App: Save Expense / Budget / Preference
  App->>Local: Write integer-paisa record + queue outbox row
  App-->>User: Instant UI update (0ms latency)
  Note over Local,Sync: Works offline without blocking UI
  Local-->>Sync: Dispatch finance:mutation event
  Sync->>Cloud: pws_sync_apply (Categories → Payment Methods → Budgets → History → Transactions → Preferences)
  Cloud-->>Sync: Compare-and-swap revision confirmation
  Sync->>Cloud: pws_sync_pull (incremental cursor)
  Cloud-->>Local: Merge remote updates or record conflict snapshot
```

---

## ✨ Core Capabilities

| Domain | Highlights |
| :--- | :--- |
| **Smart Home & Charting** | Real-time banking-style **Available Balance**, cumulative monthly budget tracker, **Daily Pace** velocity alerts, and an interactive **7-day Bezier Weekly Analysis** chart (daily expenses vs. available balance) with tap-to-inspect readouts and a zero-flicker fixed summary dock on scroll. |
| **Ledger & Filtering** | Grouped chronological history (`Last 24 Hours`, `Last 7 Days`, etc.), instant text search across titles/notes/categories/methods, entry-type filter pills (`All`, `Expenses`, `Budgets`), category filtering, and crisp touch-feedback rows. |
| **Analytics Engine** | **Financial Health Score (0–100)**, month-end run-rate projection, **Category Surge Alerts**, interactive category donut with transaction drill-down, **Weekday vs. Weekend Habits** breakdown, Payment Channels, and dynamic **3M / 6M / 12M** bar trends. |
| **Offline Vault & Sync** | Exact **integer-paisa** monetary arithmetic (zero floating-point rounding drift), Dexie v6 IndexedDB on Web PWA, `@capacitor-community/sqlite` on Android, opt-in/auto-sync Supabase Postgres with Row-Level Security (`auth.uid()`), and conflict review tools. |
| **Private Notes & Security** | Tiptap rich-text notes with task lists, color labels, freehand **SketchPad**, file attachments, Trash restore, **6-digit PBKDF2 PIN Lock** with 5-attempt cooldown, independent App Lock & Notes Lock, and native Android biometrics. |
| **Exports & Customization** | Branded **PDF Financial Statements** (`jsPDF` + `autoTable`), full **JSON Backup & Verified Restore**, **CSV Ledger Export**, **15 Currencies** (`PKR`, `USD`, `AED`, `SAR`, `EUR`, `GBP`, `INR`, etc.), 4 date formats, and **Light / Dark / System** themes. |

---

## 🛠️ Tech Stack

| Layer | Technology | Version / Role |
| :--- | :--- | :--- |
| **Frontend & UI** | React, Motion, Lucide React | `react@19.3.1`, `motion@15.0.1`, `lucide-react@1.60.0` |
| **Build & PWA** | Vite, Vite Plugin PWA, Workbox | `vite@8.3.4`, `vite-plugin-pwa@2.0.0` (autoUpdate SW) |
| **Local Persistence** | Dexie.js, Capacitor SQLite | `dexie@4.4.6`, `@capacitor-community/sqlite@8.1.1` |
| **Cloud Backend** | Supabase JS, Postgres + RLS, GoTrue | `@supabase/supabase-js@2.118.0`, `6` tables, `3` RPCs |
| **Notes & Exports** | Tiptap Editor, jsPDF, AutoTable | `@tiptap/react@3.35.0`, `jspdf@4.2.1`, `jspdf-autotable@5.0.9` |
| **Mobile Native** | Capacitor Android & Biometrics | `@capacitor/android@8.5.3`, `@capgo/capacitor-native-biometric` |
| **Testing & Hosting** | Vitest, Testing Library, Cloudflare Workers | `vitest@5.0.5` (`31` suites / `155` tests), `wrangler` |

---

## 📁 Project Structure

```text
Finance_App/
├── android/                  # Capacitor 8 Android native project
├── docs/
│   ├── assets/banner.svg     # Vector README hero banner
│   ├── screenshots/          # Mobile QA screenshots shown above
│   ├── ARCHITECTURE.md       # System architecture & boundaries
│   ├── DATA_MODEL.md         # Local & cloud schema specifications
│   └── PRD.md / ROADMAP.md   # Product specs and release roadmap
├── src/
│   ├── components/           # Reusable UI primitives, CloudAccountPanel, DatePicker
│   ├── db/                   # Dexie v6 schema & seed defaults
│   ├── features/
│   │   ├── budgets/          # Budget history & custom-duration deposits
│   │   ├── categories/       # Drag-reorderable categories & defaults
│   │   ├── dashboard/        # HomeScreen, WeeklyTrendChart, AnalyticsScreen
│   │   ├── notes/            # Tiptap rich notes, SketchPad, Trash
│   │   ├── settings/         # Onboarding, Cloud Sync, Security Lock, Export/Restore
│   │   └── transactions/     # Ledger search, filters, add/edit/detail flows
│   ├── hooks/                # useFinanceApp state orchestrator
│   ├── lib/                  # Pure integer-paisa math, velocity, trend & backup utils
│   └── services/             # Supabase auth/sync engine, PDF export, SQLite, PIN crypto
├── supabase/migrations/      # Postgres schema, RLS policies & sync RPC migrations
├── vite.config.js            # Vite + PWA + Vitest configuration
└── wrangler.json             # Cloudflare Workers static assets SPA configuration
```

---

## 🚀 Quick Start

### 1. Prerequisites
- **Node.js** `20+` and **npm**
- A **Supabase** project (optional — app runs 100% locally offline if omitted)

### 2. Install & Configure
```bash
git clone https://github.com/pasha804/pws-finance.git
cd pws-finance
npm install
cp .env.example .env.local
```

Add your Supabase project URL and **publishable** key to `.env.local` *(secret / `service_role` keys are strictly blocked in browser builds)*:
```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here
```

### 3. Develop, Test & Build
```bash
npm run dev       # Start local dev server (http://localhost:5173)
npm test          # Run all 31 Vitest suites (155 automated tests)
npm run build     # Build optimized PWA bundle into ./dist
```

---

## ☁️ Deployment

### Cloudflare Workers (Static Assets SPA)
```bash
npm run build
npx wrangler deploy
```
Configured via [wrangler.json](wrangler.json) with `"not_found_handling": "single-page-application"` serving `./dist`.

### Supabase Database & Auth
1. Apply all SQL migrations inside [`supabase/migrations/`](supabase/migrations) in chronological order (`categories`, `payment_methods`, `budgets`, `budget_history`, `transactions`, `preferences` + RLS policies + sync RPCs).
2. Add your deployed URL (e.g. `https://pws-finance.<subdomain>.workers.dev/**`) to **Supabase Authentication → URL Configuration**.
3. Configure custom SMTP (e.g., Resend / Brevo) in **Supabase Auth → SMTP Settings** for high-volume magic links, or keep auto-confirm enabled for instant Email + Password sign-ups.

### Android APK (Capacitor)
```bash
npm run build
npx cap sync android
```

---

## 📚 Further Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Local-first boundaries and module architecture
- [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md) — IndexedDB / SQLite / Postgres tables and sync metadata
- [`docs/TECH_STACK.md`](docs/TECH_STACK.md) — Dependency rationale and runtime guarantees
- [`docs/TEST_PLAN.md`](docs/TEST_PLAN.md) — Test matrix across domain math, sync, security, and UI

<div align="center">
  <br />
  <sub>Built with precision · Offline-first by design · Verified with 155 automated tests</sub>
</div>
