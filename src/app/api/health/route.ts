import { NextResponse } from "next/server";
import { getUpstreamPoolStatus } from "@/lib/supabaseServer";

const BOOT_TIME = Date.now();

export async function GET() {
  const upstream = getUpstreamPoolStatus();
  const uptimeSeconds = Math.floor((Date.now() - BOOT_TIME) / 1000);

  return NextResponse.json(
    {
      status: "ok",
      platform: process.env.VERCEL ? "Vercel Edge + Serverless" : "Node.js",
      region: process.env.VERCEL_REGION || "local",
      uptimeSeconds,
      loadBalancing: {
        ingress: "Vercel Anycast Global Edge Load Balancer",
        upstream: upstream.strategy,
        nodes: upstream.nodes,
      },
      caching: {
        polygonsApi: "s-maxage=60, stale-while-revalidate=300 + request coalescing",
        statsApi: "s-maxage=120, stale-while-revalidate=600",
        weatherApi: "s-maxage=600, stale-while-revalidate=1200 (~1.1km grid)",
        chatRag: "60s query cache + request coalescing",
      },
      rateLimiting: {
        readApis: "600 req/min per IP",
        chatRagApi: "300 req/min per IP",
      },
      timestamp: new Date().toISOString(),
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
