export interface PolygonRecord {
  polygon_id: string;
  tile_name?: string | null;
  owner_name?: string | null;
  bho_id?: string | null;
  longitude?: number | null;
  latitude?: number | null;
  centroid_x?: number | null;
  centroid_y?: number | null;
  google_maps_url?: string | null;
  bbox_minx?: number | null;
  bbox_miny?: number | null;
  bbox_maxx?: number | null;
  bbox_maxy?: number | null;
  geometry_wkt?: string | null;
  field_label?: string | null;
  chunk_id?: string | null;
  confidence_mean?: number | null;
  confidence_median?: number | null;
  confidence_min?: number | null;
  crop_type?: string | null;
  ground_truth?: boolean | null;
  // Precomputed client metrics for O(1) rendering
  area_sq_m?: number;
  area_hectares?: number;
}

export interface PaginatedPolygonsResult {
  data: PolygonRecord[];
  totalCount: number | null;
}

export interface PolygonQueryOptions {
  limit?: number;
  offset?: number;
  search?: string;
  searchField?: "all" | "polygonId" | "bhoId" | "ownerName" | "cropType";
  status?: "all" | "verified" | "pending";
  cropType?: string;
  minConfidence?: number;
  orderBy?: "polygon_id.asc" | "confidence_mean.desc" | "confidence_mean.asc";
  includeGeometry?: boolean;
}

export interface DetectPolygonRequest {
  user_lat: number;
  user_lng: number;
  gps_score: number;
  compass_deg: number;
  input_crop_type: string;
}

export interface DetectPolygonResult {
  matched_polygon_id?: string;
  match_type?: string;
  distance_meters?: number;
  polygon_bearing?: number;
  [key: string]: unknown;
}

export interface ChatMessage {
  id: string;
  sender: "user" | "bot";
  text: string;
  timestamp: string;
  matchedIds?: string[];
}
