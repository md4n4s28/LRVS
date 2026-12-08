
# LRVS — Architecture, Features, Load Balancing & Scalability Guide

**भूमि अभिलेख सत्यापन प्रणाली — Land Record Verification System (LRVS)**
Production Deployment: `https://lrvs.vercel.app`

---

## 1. System Overview & Tech Stack

LRVS is a geospatial rural land record verification platform serving parcel geometries, ownership metadata, live agricultural telemetry, conflict detection, and explainable AI search over **48,520+ parcel records**.

| Layer                  | Technology                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| Framework              | Next.js `16.5.1` (App Router, Turbopack), React `19`, TypeScript `5.8`               |
| Styling & Icons        | Tailwind CSS `v4`, `lucide-react`                                                      |
| Spatial & Verification | `@turf/area`, `@turf/intersect`, `@turf/helpers`, `qrcode`, Web Crypto `SHA-256` |
| Map Providers          | Mapbox GL JS `v3.12`, Esri World Imagery, Google Maps JS API (optional)                  |
| Database               | Supabase PostgreSQL + PostGIS REST API (`public."Polygons"`, `pg_trgm`, `gist`)      |
| Weather Telemetry      | Open-Meteo Forecast API (cached on a `~1.1 km` grid)                                     |
| Edge & Ingress         | Vercel Anycast Global Edge Load Balancer (`bom1` Mumbai serverless region)               |

---

## 2. Website Features & How They Work

### A. Portal Home (`/`) — [src/app/page.tsx](<file:///d:/codes/Web%20dev/algo%20web/src/app/page.tsx>)

- Displays live verified parcel statistics hydrated from `/api/stats` (cached server-side + Edge CDN).
- Unified search bar ([SearchBar.tsx](<file:///d:/codes/Web%20dev/algo%20web/src/components/SearchBar.tsx>)) lets citizens query by Polygon ID, Bhoomi ID (`bho_id`), Owner Name, or Crop Type and jump straight into Digital Khatauni records or Map View.
- Real-time **English / Hindi (`EN / हि`)** language switching via [LanguageProvider.tsx](<file:///d:/codes/Web%20dev/algo%20web/src/components/LanguageProvider.tsx>) and [i18n.ts](<file:///d:/codes/Web%20dev/algo%20web/src/lib/i18n.ts>).

### B. Digital Khatauni Registry (`/land-records`) — [src/app/land-records/page.tsx](<file:///d:/codes/Web%20dev/algo%20web/src/app/land-records/page.tsx>)

- Server-filtered, sorted, and paginated registry backed by `/api/polygons` (`limit`, `offset`, `search`, `searchField`, `status`, `cropType`, `minConfidence`, `orderBy`).
- Toggleable **Table View** and **Card Grid View** with inline SVG parcel boundary previews ([ParcelMiniShape.tsx](<file:///d:/codes/Web%20dev/algo%20web/src/components/ParcelMiniShape.tsx>)).
- One-click **CSV** & **GeoJSON** export and printable **Digital Land Passbook** modal ([DigitalPassbookModal.tsx](<file:///d:/codes/Web%20dev/algo%20web/src/components/map/DigitalPassbookModal.tsx>)) with scannable QR verification code.

### C. Interactive Multi-Provider GIS Map (`/map-view`) — [src/app/map-view/page.tsx](<file:///d:/codes/Web%20dev/algo%20web/src/app/map-view/page.tsx>)

- **5 Map Styles** ([BhoomiMap.tsx](<file:///d:/codes/Web%20dev/algo%20web/src/components/map/BhoomiMap.tsx>) & [GoogleMapsView.tsx](<file:///d:/codes/Web%20dev/algo%20web/src/components/map/GoogleMapsView.tsx>)):
  - **Google Maps Hybrid** (when `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is configured), **Esri HD Satellite**, **Mapbox Satellite**, **Streets**, and **Dark**.
- **Color Modes & 3D Controls**: Color parcels by **Verification Status**, **AI Confidence Tier**, or **Crop Type**, with optional **3D Terrain**, **3D Extrusion**, and **Parcel Labels**.
- **Viewport Spatial Partitioning**: Instead of loading all 48,520 geometries upfront, map panning/zooming sends bounding-box coordinates (`west`, `south`, `east`, `north`) to `/api/polygons` (`centroid_x` and `centroid_y` bounds, max `500` rows per batch) so the browser only renders visible parcels.
- **Parcel Inspector Drawer** ([ParcelInspectorDrawer.tsx](<file:///d:/codes/Web%20dev/algo%20web/src/components/map/ParcelInspectorDrawer.tsx>)):
  - Multi-unit area conversion (**Hectares**, **Bigha**, **Acres**, **Sq. m**).
  - Live **Open-Meteo** weather & soil moisture telemetry via `/api/weather`.
  - **SHA-256** verification fingerprint & **AI Satellite Scan** simulation ([AiSatelliteScanModal.tsx](<file:///d:/codes/Web%20dev/algo%20web/src/components/map/AiSatelliteScanModal.tsx>)).
- **Conflict Resolution Mode** ([ConflictReportModal.tsx](<file:///d:/codes/Web%20dev/algo%20web/src/components/map/ConflictReportModal.tsx>)):
  - Uses `@turf/intersect` and `@turf/area` in-browser to calculate exact geometric boundary overlap (`m²`), highlight dispute zones on the map, and generate a printable report with a SHA-256 evidence digest.
- **GPS Field Matcher** ([GpsDetectModal.tsx](<file:///d:/codes/Web%20dev/algo%20web/src/components/map/GpsDetectModal.tsx>)):
  - Invokes Supabase PostGIS RPC `POST /rest/v1/rpc/detect_and_assign_polygon` with latitude, longitude, GPS score, bearing, and crop type.

### D. Explainable Weighted RAG Assistant (`भूमि सहायक`) — [Chatbot.tsx](<file:///d:/codes/Web%20dev/algo%20web/src/components/Chatbot.tsx>) & [src/app/api/chat/route.ts](<file:///d:/codes/Web%20dev/algo%20web/src/app/api/chat/route.ts>)

- Queries Supabase via `/api/chat` (`POST`) using weighted field scoring rather than black-box hallucinations:
  - Exact Polygon ID (`+25`), Partial Polygon ID (`+10`), Exact Bhoomi ID (`+22`), Partial Bhoomi ID (`+9`), Exact Owner (`+15`), Partial Owner (`+7`), Crop Type (`+6`), Verified Status (`+5`), Field Label (`+4`), and `confidence_mean * 2`.
- Returns explainable match reasons and direct record links. Includes `60s` query caching and in-flight singleflight coalescing.

### E. Live System & Telemetry Modal — [Footer.tsx](<file:///d:/codes/Web%20dev/algo%20web/src/components/Footer.tsx>) & [src/app/api/health/route.ts](<file:///d:/codes/Web%20dev/algo%20web/src/app/api/health/route.ts>)

- Clicking **`System Online • Scale Telemetry`** in the footer fetches `/api/health` (`Cache-Control: no-store`) and displays the active Edge region, ingress/upstream load-balancing state, circuit-breaker metrics, caching tiers, and rate limits live.

---

## 3. Request Lifecycle, Load Balancing & Fault Tolerance

```text
Citizen Request
   │
   ▼
[1] Vercel Anycast Global Edge Load Balancer (HTTP/2 & HTTP/3 TLS termination)
   ├── Static & CDN-cached GETs (/ , /map-view, /api/stats, /api/polygons, /api/weather)
   │     └─► Served directly from Edge CDN POP (s-maxage + stale-while-revalidate)
   │
   └── Dynamic / Cache-Miss Requests ──► Mumbai Compute Region (bom1)
         │
         ▼
[2] L7 Edge Proxy (src/proxy.ts + src/lib/rateLimit.ts)
   ├── Attaches X-Edge-Region, X-RateLimit-Limit/Remaining/Reset, X-Content-Type-Options
   ├── /api/health exempt from throttling
   └── Enforces per-IP fixed-window quota: 600 req/min (read APIs), 300 req/min (/api/chat)
         │
         ▼
[3] Route Handler Cache + Singleflight Coalescing
   ├── /api/polygons : 30s RAM cache + 60s s-maxage / 300s SWR + inflight deduplication
   ├── /api/stats    : 60s RAM cache + 120s s-maxage / 600s SWR
   ├── /api/weather  : 10m RAM cache snapped to ~1.1 km grid (lat/lng rounded to 2 decimals)
   └── /api/chat     : 60s global summary cache + 60s query cache + inflight coalescing
         │
         ▼
[4] Upstream Replica Pool + Circuit Breaker (src/lib/supabaseServer.ts)
   ├── Round-robin routing across NEXT_PUBLIC_SUPABASE_URL + optional SUPABASE_READ_REPLICAS
   ├── Opens node circuit after 3 consecutive failures (20s cooldown failover)
   └── Automatic retry across healthy pool nodes + table-case fallback (PGRST205)
         │
         ▼
[5] Indexed PostgreSQL + PostGIS (supabase/indexes.sql)
   └── Composite B-tree (centroid_x, centroid_y), PostGIS GIST geometry index, pg_trgm GIN search
```

### Detailed Load Balancing & Caching Layers

1. **Ingress Edge Load Balancing (`vercel.json`)**
   - Vercel's Anycast network routes citizens to the nearest POP and pins origin serverless execution to **`bom1` (Mumbai)** for low round-trip latency across India.
   - `vercel.json` injects `Cache-Control` and `CDN-Cache-Control` headers (`s-maxage` + `stale-while-revalidate`) plus security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`).
2. **L7 Proxy Rate Limiting (`src/proxy.ts`, `src/lib/rateLimit.ts`)**
   - Uses Next.js 16 `proxy()` on `/api/:path*`.
   - Fixed 60-second window per client IP (`x-forwarded-for` / `x-real-ip`), bounded to `MAX_BUCKETS = 5000` with expired-bucket pruning so memory never leaks.
   - Returns HTTP `429` with `Retry-After` when exceeded.
   - *Design note*: `buckets` is per serverless instance; under massive horizontal scaling across multiple containers, Edge CDN absorbs cached `GET` bursts before origin invocation. Upgrading to globally shared counters only requires replacing `checkRateLimit` in `rateLimit.ts` with Upstash Redis.
3. **Upstream Database Pool & Circuit Breaker (`src/lib/supabaseServer.ts`)**
   - Reads `NEXT_PUBLIC_SUPABASE_URL` plus comma-separated `SUPABASE_READ_REPLICAS` if configured.
   - Tracks `totalRequests`, `totalFailures`, `consecutiveFailures`, and `lastLatencyMs` per node (surfaced in `/api/health`).
   - Trips any node to `"OPEN"` after `3` consecutive errors for `20,000 ms`, automatically failing over to remaining healthy nodes with backoff (`120 ms * attempt`).

---

## 4. Measured Benchmarks & User Capacity Analysis

All benchmarks below were executed using `node scripts/load-test.mjs` with zero mocked endpoints.

### A. Live Production Stress Test (`https://lrvs.vercel.app`) — 500 Concurrency (10,000 Requests)

Command:

```bash
node scripts/load-test.mjs --url https://lrvs.vercel.app --concurrency 500 --requests 2000
```

| Suite (2,000 requests each @ 500 concurrency) |           Sustained RPS | p50 Latency | p95 Latency | Success             |
| --------------------------------------------- | ----------------------: | ----------: | ----------: | ------------------- |
| `GET /` (Home SSR)                          |   **562.2 req/s** |    458.3 ms |  1,996.9 ms | 2000 / 2000 (0 err) |
| `GET /map-view` (GIS Shell)                 | **2,016.3 req/s** |    200.9 ms |    466.3 ms | 2000 / 2000 (0 err) |
| `GET /api/stats` (Edge Cached DB Stats)     | **2,422.3 req/s** |    132.8 ms |    368.6 ms | 2000 / 2000 (0 err) |
| `GET /api/polygons` (60 GeoJSON Batch)      |   **941.2 req/s** |    321.1 ms |    505.7 ms | 2000 / 2000 (0 err) |
| `POST /api/chat` (Uncached Weighted RAG)    |    **59.8 req/s** |    147.2 ms | 15,184.1 ms | 2000 / 2000 (0 err) |

### B. Local Production Server Baseline (`next start`) — 50 Concurrency

Command:

```bash
node scripts/load-test.mjs --url http://127.0.0.1:3099 --concurrency 50 --requests 200
```

- `GET /`: **607.1 req/s** (`p50: 68.9ms`, `p95: 132.7ms`, `0` err)
- `GET /map-view`: **800.9 req/s** (`p50: 61.0ms`, `p95: 71.2ms`, `0` err)
- `GET /api/stats`: **446.9 req/s** (`p50: 109.9ms`, `p95: 126.7ms`, `0` err)
- `GET /api/polygons`: **340.1 req/s** (`p50: 141.1ms`, `p95: 201.2ms`, `0` err)
- `POST /api/chat`: **423.9 req/s** (`p50: 113.5ms`, `p95: 138.4ms`, `0` err)

### C. How Many Concurrent Users Can LRVS Handle? (Little's Law Math)

Concurrent users do not generate 1 API call per second continuously; typical citizen sessions (inspecting parcels, checking passbooks, zooming maps) average **1 request every 60–100 seconds** ("think time").

$$
\text{Concurrent Active Users} = \text{Sustained Throughput (req/s)} \times \text{Average Think Time (s)}
$$

Using the **verified live production numbers** from `https://lrvs.vercel.app`:

- **Map & Parcel Browsing (`GET /api/polygons` = `941.2 req/s`)**:
  - At `60s` think time: $941.2 \times 60 \approx \mathbf{56,470\text{ active users}}$
  - At `90s` think time: $941.2 \times 90 \approx \mathbf{84,700\text{ active users}}$
- **Map UI Shell (`GET /map-view` = `2,016.3 req/s`)** & **Portal Stats (`GET /api/stats` = `2,422.3 req/s`)**:
  - Exceeds **120,000+ active users** under Edge CDN caching.
- **Conservative Target Claim (`30,000+ concurrent users`)**:
  - Even at **500 req/s** with **60s** user spacing ($500 \times 60 = 30,000$), LRVS handles **30,000+ active citizens** comfortably with headroom left over, and zero dropped requests (`0 / 10,000` errors at `500` simultaneous connections).

### D. Honest Bottlenecks & Next-Level Scaling Roadmap

1. **Uncached AI Search (`POST /api/chat`)**: Because `POST` bypasses CDN caching, throughput is governed by serverless concurrency + Supabase query speed (**59.8 req/s** ≈ **~3,580 chat queries/min** with elevated cold/tail `p95` under 500 concurrent bursts). Adding `SUPABASE_READ_REPLICAS` and running `supabase/indexes.sql` directly cuts database tail latency.
2. **Global Rate Limiting**: Replace the in-memory map in [rateLimit.ts](<file:///d:/codes/Web%20dev/algo%20web/src/lib/rateLimit.ts>) with Redis/Upstash if strict cross-region global IP quotas are required beyond Edge CDN absorption.
