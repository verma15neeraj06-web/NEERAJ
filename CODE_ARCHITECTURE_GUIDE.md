# Global Consumer Coin (GCC) — Complete Application Code & Architecture Guide

## Overview
Global Consumer Coin (`globalconsumerscoins.com`) is a full-stack TypeScript web application providing an international banking wallet, encrypted database vault, dual-rail payment stack, live multi-currency pricing engine, and 195-country marketplace & service modules across 205 languages.

## Tech Stack
- **Frontend:** React 19, Vite 8, Tailwind CSS v4, Wouter routing, TanStack Query, tRPC Client, Lucide icons
- **Backend:** Express 4 + Hono 5 (`server.ts` / `server/app.ts`), tRPC Server v11 with SuperJSON, Zod v4 validation
- **Database:** PostgreSQL (Cloud SQL / Neon compatible) via Drizzle ORM (`src/db/schema.ts`)
- **Security:** AES-256-GCM envelope encryption + HMAC-SHA256 blind indexes (`server/services/crypto-vault.ts`), CSPRNG IDs/OTPs/refs, bcrypt password hashing, HttpOnly session cookies, per-IP rate limiting (`server/services/rate-limit.ts`)
- **Documents:** Printable HTML/SVG QR receipts, ID cards, appointment slips, tickets, warranty invoices & WHO GDP manifests (`client/src/lib/print.ts`)

## Directory Map
```text
/
├── server.ts                  # Main server entry (Express + Hono + Vite dev / dist/public prod)
├── vite.config.ts             # Vite build config (root: client/, outDir: dist/public)
├── package.json               # Scripts and dependencies
├── .env.example               # Environment variable placeholders (never commit real secrets)
├── metadata.json              # App name, description, and capabilities
├── src/db/                    # Drizzle PostgreSQL schema (52 tables) & drizzle.config.ts
├── drizzle/                   # Schema re-export & migration config
├── shared/                    # Shared 195-country catalogs, types & pricing calculators (35 files)
│   ├── gcc.ts                 # 195 countries, IBAN/SWIFT helpers, LEDGER_LABELS
│   ├── healthcare.ts          # Hospitals, clinics, pharmacies & wholesale agencies (24 networks, 30 items)
│   ├── electronics.ts         # Phones, Android, laptops & computers (24 brands)
│   ├── recharges.ts           # Mobile, DTH & broadband carriers (216 operators)
│   ├── dualRail.ts            # Dual-rail payment stack models
│   └── aviation.ts, cabs.ts, cinemas.ts, cosmetics.ts, apparel.ts, fuel.ts,
│       groceries.ts, googleServices.ts, hospitality.ts, jewelry.ts, maritime.ts, ...
├── server/
│   ├── app.ts                 # Hono API mount (/api/health, /trpc/*, /api/admin/download-source, /api/bridge/*, /app-storage/*)
│   ├── routers.ts             # All tRPC consumer & admin routers
│   ├── db.ts                  # Core DB queries, auth, wallet & encrypted backfill logic
│   ├── healthcare.ts          # Healthcare catalog, quotes, atomic orders, refunds & admin ops
│   ├── electronics.ts         # Electronics catalog, quotes, orders & refunds
│   ├── recharges.ts           # Telecom, DTH & broadband recharge engine
│   ├── flights.ts, fuel.ts, hotels.ts, cabs.ts, groceries.ts, cinemas.ts,
│   │   ships.ts, jewelry.ts, apparel.ts, cosmetics.ts, googleServices.ts
│   └── services/
│       ├── catalogSync.ts     # Automatic live FX (166 currencies), 22K gold spot & media sync (17 categories)
│       ├── crypto-vault.ts    # AES-256-GCM DB encryption vault & HMAC blind indexing
│       ├── dualRail.ts        # Dual-rail settlement orchestration
│       ├── sourceExport.ts    # Authenticated admin-only ZIP export generator (excludes secrets)
│       ├── teamilyBridge.ts   # Signed HMAC-SHA256 webhook bridge, pull feed & expiring copy links
│       ├── fx-feed.ts, fx.ts  # Keyless FX rate feeds (open.er-api.com + ECB Frankfurter backup)
│       ├── rate-limit.ts      # In-memory request throttling
│       ├── telecomGateway.ts  # Multi-provider telecom/BBPS gateway adapter
│       └── crossborder.ts, paytm.ts, wise.ts, sessions.ts, official-email.ts, translate.ts
└── client/
    ├── index.html             # HTML entry, SEO meta tags, OpenGraph, Twitter & JSON-LD
    ├── public/images/         # 15 studio category images (JPG)
    └── src/
        ├── App.tsx            # Wouter router (public, /wallet/*, /admin/*)
        ├── components/gcc/    # AppShell, ProductMedia, Coin, LiveWorldRails, LanguagePicker, ui
        ├── lib/print.ts       # QR receipts, warranties, boarding passes, GDP manifests
        ├── pages/             # Home, Wallet, Login, Register, Deposit, Withdraw, Transfer, Ledger, ...
        ├── pages/wallet/      # 19 consumer module pages (incl. Healthcare.tsx, Electronics.tsx, DualRail.tsx)
        └── pages/admin/       # 46 admin console pages (incl. AdminHealthcare.tsx, AdminBridge.tsx, AdminDashboard.tsx)
```

## Database Schema (52 PostgreSQL Tables in `src/db/schema.ts`)
- **Identity & Security:** `users`, `profiles`, `wallets`, `session_epochs`, `auth_attempts`, `password_resets`, `id_cards`, `id_card_renewal_requests`, `files`
- **Core Banking, Scheme & Bridge:** `ledger`, `settings`, `salary_posts`, `referrals`, `appointments`, `resignations`, `awards`, `banknotes`, `quality_index`, `partners`, `emergency_allocations`, `complaints`, `bank_accounts`, `bank_account_movements`, `transfers`, `cross_border_quotes`, `cross_border_limits`, `payout_accounts`, `gateway_orders`, `gateway_webhook_events`, `crypto_addresses`, `deposit_claims`, `payment_rails`, `fx_rates`, `translations`, `change_requests`, `consumer_data_intake`, `consumer_data_chunks`, `bridge_events`
- **195-Country Marketplace & Services:** `flight_bookings`, `fuel_purchases`, `hotel_bookings`, `cab_bookings`, `grocery_orders`, `cinema_bookings`, `ship_bookings`, `digital_service_orders`, `jewelry_orders`, `apparel_orders`, `cosmetic_orders`, `recharge_orders`, `electronics_orders`, `healthcare_orders`

## 17 Live-Synced Categories (`server/services/catalogSync.ts`)
`hotel`, `aeroplane`, `mobile`, `computer`, `grocery`, `fuel`, `cab`, `cinema`, `ship`, `jewelry`, `apparel`, `cosmetics`, `digital`, `hospital`, `clinic`, `pharmacy`, `medical_wholesale`

## Local Setup & Deployment
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy environment template and fill in your PostgreSQL database URL and optional provider keys:
   ```bash
   cp .env.example .env
   ```
3. Push database schema:
   ```bash
   npx drizzle-kit push --config src/db/drizzle.config.ts
   ```
4. Development mode (port `3000`):
   ```bash
   npm run dev
   ```
5. Type-check & production build:
   ```bash
   npm run lint
   npm run build
   NODE_ENV=production npm start
   ```

## Security Notes for Exported Archives
This archive intentionally excludes `.env`, secret keys, private certificates (`*.pem`, `*.key`), local databases (`*.sqlite`, `*.db`), log files, `node_modules`, `dist`, `.git`, and `.aistudio`. Configure real secrets exclusively via your hosting platform's environment variables before deploying to production.
