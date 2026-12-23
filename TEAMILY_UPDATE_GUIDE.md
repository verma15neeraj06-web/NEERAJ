# Teamily Full Application Read & Update Guide

This archive contains the complete **Global Consumer Coin** application packaged for **https://gcc-wallet-t867dh10.teamily.run**.

Start by reading **`TEAMILY_MANIFEST.json`** (machine-readable inventory of all 52 tables, 17 live categories, API routes, bridge webhook contract, env var names, and update commands).

## What Is Included
- **Frontend (`client/`):** React 19 + Vite 8 + Tailwind CSS v4, Wouter router, 19 wallet modules (including 195-country Healthcare: hospitals, clinics, pharmacies, wholesale medical agencies), 46 admin console pages (including `/admin/healthcare` and `/admin/bridge`), QR receipt print templates, and all 15 studio images (`client/public/images/`).
- **Backend (`server/` & `server.ts`):** Express 4 + Hono 5 + tRPC v11 API, AES-256-GCM DB encryption vault, automatic 17-category FX/gold/media sync, source ZIP exporter, and HMAC-SHA256 Teamily sync bridge.
- **Shared (`shared/`):** 35 files covering 195 countries, 166 currencies, IBAN/SWIFT helpers, healthcare networks, electronics, recharges, and pricing calculators.
- **Database (`src/db/` & `drizzle/`):** Drizzle ORM PostgreSQL schema with all **52 tables** (including `healthcare_orders` and `bridge_events`).
- **Blueprints:** `TEAMILY_MANIFEST.json`, `CODE_ARCHITECTURE_GUIDE.md`, `.env.example` (no real secrets included).

## Step-by-Step Update on `gcc-wallet-t867dh10.teamily.run`
1. **Back up** your existing `.env` file and database before overwriting files.
2. **Extract** the contents of `global-consumer-coin/` into your `teamily.run` workspace root (do **not** delete your existing `.env`).
3. **Install dependencies:**
   ```bash
   npm install
   ```
4. **Verify environment variables** (refer to `.env.example` — never commit real secrets):
   - Required: `DATABASE_URL`, `JWT_SECRET`, `APP_URL`
   - Live sync bridge: `TEAMILY_BRIDGE_URL="https://gcc-wallet-t867dh10.teamily.run/api/gcc-bridge/events"` and `TEAMILY_BRIDGE_SECRET` (same 16+ char secret on both servers)
   - Optional: payment gateways (`PAYTM_*`, `RAZORPAY_*`, `WISE_*`), telecom carriers (`BBPS_*`, `RELOADLY_*`, `DING_*`, `DTONE_*`), `DATA_ENCRYPTION_KEY`, `PEXELS_API_KEY`, `CATALOG_MEDIA_FEED_URL`
5. **Sync PostgreSQL schema (52 tables):**
   ```bash
   npx drizzle-kit push --config src/db/drizzle.config.ts
   ```
6. **Type-check, build, and start (port `3000`):**
   ```bash
   npm run lint
   npm run build
   NODE_ENV=production npm start
   ```

## Live Task Sync Bridge Verification
Implement `POST /api/gcc-bridge/events` on `https://gcc-wallet-t867dh10.teamily.run` to verify the HMAC-SHA256 header:
- Header `x-gcc-bridge-timestamp`: Unix timestamp string
- Header `x-gcc-bridge-signature`: `sha256=<HMAC-SHA256(TEAMILY_BRIDGE_SECRET, timestamp + "." + rawBody)>`
- Compare using `crypto.timingSafeEqual`.
- Return HTTP `200` JSON `{ ok: true, received: event.eventId }`.

Every healthcare order, electronics order, refund, live catalog sync, and bridge copy download emits a non-PII event recorded in `bridge_events`.
