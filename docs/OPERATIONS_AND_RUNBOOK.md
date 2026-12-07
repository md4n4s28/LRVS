# LRVS — Operations Runbook, Commands, Stress Testing & FAQ

This document covers local setup, Windows PowerShell specifics, database indexing, live & local stress-test procedures, Vercel deployment, and common troubleshooting FAQs.

---

## 1. Prerequisites & Environment Setup

### Required Software
- **Node.js** `20+` (verified working with Node `24` + `turbopackPluginRuntimeStrategy: "forceWorkerThreads"` in `next.config.ts`)
- **npm** (`npm.cmd` on Windows PowerShell if execution policy blocks `.ps1` shims)

### Environment Variables (`.env.local`)
Copy `.env.example` to `.env.local` and configure your keys (never commit `.env.local`):

```env
# Primary Supabase PostGIS REST endpoint & key (Required)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co/rest/v1
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key

# Mapbox GL JS token for Satellite / Streets / Dark / 3D Terrain (Required for Mapbox layers)
NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN=your_mapbox_access_token

# Optional: Enables embedded Google Maps Hybrid view
# NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=

# Optional: Comma-separated read replicas for round-robin + circuit-breaker failover
# SUPABASE_READ_REPLICAS=https://replica-1.supabase.co/rest/v1,https://replica-2.supabase.co/rest/v1
```

---

## 2. How to Run the Website & Important Commands

> **Windows PowerShell Note**: If your machine restricts PowerShell `.ps1` scripts (`npm.ps1 cannot be loaded because running scripts is disabled`), always invoke **`npm.cmd`** and **`npx.cmd`** instead of `npm` / `npx`.

### Development & Verification Commands (`package.json`)

| Action | Command (PowerShell / CMD) | Purpose |
|---|---|---|
| Install dependencies | `npm.cmd install` | Installs packages from `package-lock.json` |
| Run dev server | `npm.cmd run dev` | Starts Next.js dev server at `http://localhost:3000` |
| Lint codebase | `npm.cmd run lint` | Runs `eslint .` across all TypeScript/React files |
| TypeScript check | `npx.cmd tsc --noEmit` | Verifies strict types without emitting JS |
| Production build | `npm.cmd run build` | Builds optimized Next.js Turbopack production bundle |
| Start production server | `npm.cmd start` (or `npx.cmd next start -p 3099`) | Serves the compiled `.next` production build |
| Run load benchmark | `npm.cmd run load-test -- --url ...` | Runs `scripts/load-test.mjs` against target URL |

### One-Line Full Pre-Push Check (PowerShell)
```powershell
npm.cmd run lint; if ($LASTEXITCODE -eq 0) { npx.cmd tsc --noEmit }; if ($LASTEXITCODE -eq 0) { npm.cmd run build }
```

---

## 3. Stress Testing & Health Verification Commands

### A. Stress Test Live Production (`https://lrvs.vercel.app`)
Standard verification (`concurrency=50`, `200` requests/suite = `1,000` total requests):
```bash
node scripts/load-test.mjs --url https://lrvs.vercel.app --concurrency 50 --requests 200
```

Heavy concurrency stress test (`concurrency=500`, `2000` requests/suite = `10,000` total requests):
```bash
node scripts/load-test.mjs --url https://lrvs.vercel.app --concurrency 500 --requests 2000
```

### B. Stress Test Locally Against Production Build
Always benchmark against `next start` (never `next dev`, which compiles routes on the fly):
```powershell
# Terminal 1: Build and start production server
npm.cmd run build
npx.cmd next start -p 3099

# Terminal 2: Run benchmark against port 3099
node scripts/load-test.mjs --url http://127.0.0.1:3099 --concurrency 50 --requests 200
```

### C. Inspect Live Load-Balancer, Region & Rate-Limit Headers
In PowerShell:
```powershell
# 1. Check /api/health telemetry JSON
Invoke-RestMethod -Uri "https://lrvs.vercel.app/api/health" | ConvertTo-Json -Depth 5

# 2. Inspect Vercel Edge, Cache & Rate-Limit response headers
(Invoke-WebRequest -Uri "https://lrvs.vercel.app/api/stats" -UseBasicParsing).Headers
```
Expected headers on `/api/stats`:
- `X-Vercel-Id`: starts with `bom1::` (Mumbai region)
- `X-Edge-Region`: `bom1`
- `Cdn-Cache-Control`: `public, s-maxage=60, stale-while-revalidate=300`
- `X-Ratelimit-Limit`: `600`
- `X-Ratelimit-Remaining`: decrements per request within the 60s window

---

## 4. Database Performance Setup (`supabase/indexes.sql`)

To ensure fast spatial viewport filtering and case-insensitive search across **48,520+ polygons**, run the SQL statements in [supabase/indexes.sql](file:///d:/codes/Web%20dev/algo%20web/supabase/indexes.sql) inside your **Supabase Dashboard → SQL Editor**:
- Enables `pg_trgm` and `postgis` extensions
- Adds composite B-tree index `idx_polygons_centroid_xy` on `(centroid_x, centroid_y)` for bounding-box map loads
- Adds PostGIS GiST index `idx_polygons_geometry_gist` for `detect_and_assign_polygon` RPC
- Adds `ground_truth`, `confidence_mean`, and GIN trigram indexes (`owner_name`, `bho_id`, `polygon_id`)

---

## 5. Deploying to Vercel

1. Verify `npm.cmd run lint`, `npx.cmd tsc --noEmit`, and `npm.cmd run build` pass locally.
2. Push your branch to GitHub (`main`).
3. Import the repository in Vercel and configure **Project Settings → Environment Variables** using the keys from `.env.example`.
4. Deploy — [vercel.json](file:///d:/codes/Web%20dev/algo%20web/vercel.json) automatically applies:
   - Function region pinning: `"regions": ["bom1"]`
   - CDN edge caching headers on `/api/polygons`, `/api/stats`, `/api/weather`, and `no-store` on `/api/health`
   - Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`)

---

## 6. Frequently Asked Questions (FAQ)

### Q1. Why does the Vercel Analytics chart show `Demo Data` (`21,165 Visitors`) even after running `load-test.mjs`?
`Demo Data` is Vercel Web Analytics' placeholder preview shown before Web Analytics (`@vercel/analytics`) is enabled in your project. Additionally, Web Analytics only counts real browser JS pageviews — it intentionally ignores automated CLI `fetch` calls from `load-test.mjs`. Check **Vercel Dashboard → Logs / Observability** or `/api/health` + terminal output for real request metrics.

### Q2. Why did `load-test.mjs` return HTTP `429 Rate limit exceeded` when run twice quickly?
[src/proxy.ts](file:///d:/codes/Web%20dev/algo%20web/src/proxy.ts) enforces **`600 req/min` per IP** on read APIs and **`300 req/min` per IP** on `/api/chat` to protect the database from single-IP abuse. Wait 60 seconds (or check `Retry-After` header) between repeated single-IP runs.

### Q3. Why did `npm` / `npx` fail in Windows PowerShell with an execution policy error?
Windows machines often disable `.ps1` scripts. Use `npm.cmd` and `npx.cmd` instead of `npm` and `npx`.

### Q4. Do I need a Google Maps API key to use `/map-view`?
No. `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is optional. Without it, `/map-view` still works with **Esri HD Satellite**, **Mapbox Satellite**, **Streets**, and **Dark** styles via Mapbox GL JS.

### Q5. How do I check if Supabase failover or read replicas are active?
Open `https://lrvs.vercel.app/api/health` (or click **`System Online • Scale Telemetry`** in the website footer). The `loadBalancing.nodes` array lists every primary/replica host, its `circuitState` (`CLOSED` or `OPEN`), request/failure counts, and last measured query latency in milliseconds.

### Q6. Why do local `next build` runs occasionally throw `EPERM: operation not permitted, mkdir .next\server\...` on Windows?
Windows file locks or parallel Turbopack worker creation can intermittently trigger a transient `EPERM` on `.next`. Re-running `npm.cmd run build` clears it cleanly.
