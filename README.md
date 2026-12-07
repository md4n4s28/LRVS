# भूमि अभिलेख सत्यापन प्रणाली — Land Record Verification System (LRVS)

A geospatial rural land record verification platform built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Supabase (PostGIS REST API)**, **Google Maps JS API**, **Mapbox GL JS + Esri World Imagery**, and **Turf.js**.

## Key Features

- **Interactive Multi-Provider GIS Map (`/map-view`)**:
  - Switch seamlessly between **Google Maps Hybrid**, **Esri HD Satellite**, **Mapbox Satellite**, **Streets**, and **Dark** styles.
  - Color-code parcels by **Verification Status**, **AI Confidence Tier**, or **Crop Type**, with optional **3D Terrain**, **3D Extrusion**, and **Parcel Labels**.
  - **Parcel Inspector Drawer**: Multi-unit area (**Hectares**, **Bigha**, **Acres**, **Sq. m**), confidence breakdown, live **Open-Meteo** weather & soil moisture telemetry, **SHA-256** verification certificate, **AI Satellite Scan** simulation, and **1-Click Digital Passbook**.
  - **Conflict Resolution Mode**: Computes exact geometric overlap area (`m²`) via Turf.js, highlights overlapping boundaries on the map, and generates a printable Conflict Report with SHA-256 evidence hash.
  - **GPS Field Matcher**: Calls Supabase RPC `POST /rest/v1/rpc/detect_and_assign_polygon` with latitude, longitude, GPS score, compass bearing, and crop type.
- **Digital Khatauni Registry (`/land-records`)**:
  - Server-side filtered, sorted, and paginated view across 48,000+ Supabase polygons with Table/Card Grid views, **CSV** & **GeoJSON** export, and printable **Digital Land Passbook** with QR code.
- **Bilingual UI (`EN / हि`) & Weighted RAG Assistant (`भूमि सहायक`)**:
  - Real-time English / Hindi toggle across the portal.
  - Floating chatbot powered by `/api/chat` weighted RAG scoring over Supabase polygon records with explainable match weights and voice input.

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and configure your keys:
   ```bash
   cp .env.example .env.local
   ```
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN`
   - `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` *(optional, enables embedded Google Maps)*
3. Run the development server:
   ```bash
   npm run dev
   ```

## Scalability & Load Balancing Architecture (Vercel Ready)

Designed to sustain high citizen concurrency with sub-10ms Edge cache hits and resilient database upstream routing:

- **Vercel Anycast Edge + Region Pinning (`vercel.json`)**:
  - Serverless functions pinned to `bom1` (Mumbai) for lowest round-trip latency to Indian field users and Supabase regional nodes.
  - Edge CDN caching via `Cache-Control` / `CDN-Cache-Control: s-maxage` + `stale-while-revalidate` on `/api/polygons` (30s/300s), `/api/stats` (60s/300s), and `/api/weather` (300s/900s).
- **L7 Proxy Rate Limiter (`src/proxy.ts` + `src/lib/rateLimit.ts`)**:
  - Next.js 16 Edge proxy enforces sliding/fixed-window per-IP rate limits (`600 req/min` for `/api/*`, `300 req/min` for `/api/chat`, `/api/health` exempt) and attaches `X-Edge-Region` and `X-RateLimit-*` telemetry headers.
- **Upstream Round-Robin Load Balancer & Circuit Breaker (`src/lib/supabaseServer.ts`)**:
  - Distributes read queries across `NEXT_PUBLIC_SUPABASE_URL` and optional `SUPABASE_READ_REPLICAS`, trips unhealthy nodes after 3 consecutive failures (20s cooldown), and fails over with backoff retries.
- **Spatial Viewport Partitioning & Indexed Queries (`supabase/indexes.sql`)**:
  - Map queries bound requests to the active viewport (`bbox` + dynamic `limit`), paired with B-tree and PostGIS GiST indexes for rapid spatial and search lookups across 48,000+ parcels.
- **Built-in Telemetry & Load Benchmarking**:
  - Live health & pool status endpoint at `/api/health` (viewable from the footer **System Telemetry** button).
  - Run local concurrency stress tests with:
    ```bash
    npm run load-test
    ```

## Deploying to Vercel

1. Push the repository to GitHub and import it in [Vercel](https://vercel.com/new).
2. Add the environment variables from `.env.example` in Vercel **Project Settings → Environment Variables**.
3. Deploy — `vercel.json` automatically configures `bom1` regional routing, CDN cache headers, and security headers.

## Documentation

- [Architecture, Features, Load Balancing & Scalability](docs/ARCHITECTURE_AND_SCALABILITY.md) — Detailed feature walkthrough, request lifecycle, multi-tier caching, circuit-breaker failover, live stress-test results, and 30,000+ user capacity math.
- [Operations Runbook, Stress Testing & FAQ](docs/OPERATIONS_AND_RUNBOOK.md) — Local setup, PowerShell/npm commands, stress-testing commands, Supabase indexing, Vercel deployment checklist, and FAQs.
