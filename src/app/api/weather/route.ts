import { NextRequest, NextResponse } from "next/server";

interface WeatherPayload {
  temp: number | string;
  wind: number | string;
  soil: number | string;
  cropHint: string;
}

const weatherCache = new Map<string, { value: WeatherPayload; ts: number }>();
const WEATHER_TTL_MS = 600_000; // 10 minutes

export async function GET(req: NextRequest) {
  const latRaw = Number(req.nextUrl.searchParams.get("lat"));
  const lngRaw = Number(req.nextUrl.searchParams.get("lng"));

  if (!Number.isFinite(latRaw) || !Number.isFinite(lngRaw)) {
    return NextResponse.json(
      { error: "Valid lat and lng query params required" },
      { status: 400 }
    );
  }

  // Snap to ~1.1km grid so neighboring parcels share cached weather
  const lat = latRaw.toFixed(2);
  const lng = lngRaw.toFixed(2);
  const key = `${lat},${lng}`;

  const hit = weatherCache.get(key);
  if (hit && Date.now() - hit.ts < WEATHER_TTL_MS) {
    return NextResponse.json(hit.value, {
      headers: {
        "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1200",
        "X-Cache": "HIT",
      },
    });
  }

  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,wind_speed_10m&hourly=soil_moisture_3_to_9cm&timezone=auto`,
      { cache: "no-store" }
    );
    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP ${res.status}`);
    }
    const wx = (await res.json()) as {
      current?: { temperature_2m?: number; wind_speed_10m?: number };
      hourly?: { soil_moisture_3_to_9cm?: number[] };
    };

    const temp = wx.current?.temperature_2m ?? "-";
    const wind = wx.current?.wind_speed_10m ?? "-";
    const soil = wx.hourly?.soil_moisture_3_to_9cm?.[0] ?? "N/A";

    let cropHint = "Suitable for Wheat";
    if (typeof temp === "number" && temp > 30) cropHint = "Suitable for Cotton";
    if (typeof soil === "number" && soil > 0.3) cropHint = "Suitable for Rice";

    const value: WeatherPayload = { temp, wind, soil, cropHint };
    weatherCache.set(key, { value, ts: Date.now() });

    return NextResponse.json(value, {
      headers: {
        "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1200",
        "X-Cache": "MISS",
      },
    });
  } catch (err) {
    console.error("/api/weather error:", err);
    return NextResponse.json(
      { error: "Weather telemetry unavailable" },
      { status: 502 }
    );
  }
}
