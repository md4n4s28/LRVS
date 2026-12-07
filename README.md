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
