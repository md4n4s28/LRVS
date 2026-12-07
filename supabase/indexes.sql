-- Recommended PostgreSQL + PostGIS indexes for scaling public."Polygons"
-- beyond 48,520+ rows under concurrent read & search workloads.

create extension if not exists pg_trgm;
create extension if not exists postgis;

-- 1. Spatial viewport queries (used by /api/polygons?west=...&east=...&south=...&north=...)
create index if not exists idx_polygons_centroid_xy
  on public."Polygons" (centroid_x, centroid_y);

-- 2. PostGIS GIST spatial index (used by detect_and_assign_polygon RPC)
create index if not exists idx_polygons_geometry_gist
  on public."Polygons" using gist (geometry);

-- 3. Verification & confidence sorting/filtering
create index if not exists idx_polygons_ground_truth
  on public."Polygons" (ground_truth);

create index if not exists idx_polygons_confidence_mean
  on public."Polygons" (confidence_mean desc nulls last);

-- 4. Fast case-insensitive ILIKE search across owner_name, bho_id, polygon_id, crop_type
create index if not exists idx_polygons_owner_trgm
  on public."Polygons" using gin (owner_name gin_trgm_ops);

create index if not exists idx_polygons_bho_id_trgm
  on public."Polygons" using gin (bho_id gin_trgm_ops);

create index if not exists idx_polygons_polygon_id_trgm
  on public."Polygons" using gin (polygon_id gin_trgm_ops);
