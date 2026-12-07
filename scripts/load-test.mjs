#!/usr/bin/env node

/**
 * Concurrency & Latency Load Test for LRVS
 * Usage:
 *   node scripts/load-test.mjs --url http://127.0.0.1:3000 --concurrency 50 --requests 200
 */

const args = process.argv.slice(2);
function getArg(name, fallback) {
  const idx = args.indexOf(`--${name}`);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
}

const BASE_URL = getArg("url", "http://127.0.0.1:3000").replace(/\/+$/, "");
const CONCURRENCY = Number(getArg("concurrency", 50));
const REQUESTS_PER_SUITE = Number(getArg("requests", 200));

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)
  );
  return sorted[idx];
}

async function runSuite({ name, path, method = "GET", body }) {
  const latencies = [];
  let okCount = 0;
  let errCount = 0;
  let nextIdx = 0;

  // Warmup 1 request so caches/routes compile/prime cleanly
  try {
    await fetch(`${BASE_URL}${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    // ignore warmup failure; captured in suite run
  }

  const startedAt = performance.now();

  async function worker() {
    while (true) {
      const i = nextIdx++;
      if (i >= REQUESTS_PER_SUITE) break;
      const t0 = performance.now();
      try {
        const res = await fetch(`${BASE_URL}${path}`, {
          method,
          headers: body ? { "Content-Type": "application/json" } : undefined,
          body: body ? JSON.stringify(body) : undefined,
        });
        await res.arrayBuffer();
        const dt = performance.now() - t0;
        latencies.push(dt);
        if (res.ok) okCount++;
        else errCount++;
      } catch {
        latencies.push(performance.now() - t0);
        errCount++;
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  const totalSec = (performance.now() - startedAt) / 1000;
  const sorted = [...latencies].sort((a, b) => a - b);
  const avg =
    latencies.reduce((sum, v) => sum + v, 0) / Math.max(1, latencies.length);
  const rps = REQUESTS_PER_SUITE / Math.max(0.001, totalSec);

  return {
    name,
    requests: REQUESTS_PER_SUITE,
    concurrency: CONCURRENCY,
    okCount,
    errCount,
    rps: rps.toFixed(1),
    avgMs: avg.toFixed(1),
    p50Ms: percentile(sorted, 50).toFixed(1),
    p95Ms: percentile(sorted, 95).toFixed(1),
    maxMs: (sorted[sorted.length - 1] || 0).toFixed(1),
  };
}

async function main() {
  console.log(
    `\n🚀 LRVS Load Benchmark -> ${BASE_URL} (concurrency=${CONCURRENCY}, requests/suite=${REQUESTS_PER_SUITE})\n`
  );

  const suites = [
    { name: "GET / (Home SSR)", path: "/" },
    { name: "GET /map-view (GIS Shell)", path: "/map-view" },
    { name: "GET /api/stats (Cached DB Stats)", path: "/api/stats" },
    {
      name: "GET /api/polygons (60 GeoJSON Batch)",
      path: "/api/polygons?limit=60&offset=0",
    },
    {
      name: "POST /api/chat (Weighted RAG)",
      path: "/api/chat",
      method: "POST",
      body: { message: "Rakesh Kumar", sessionId: "bench" },
    },
  ];

  const results = [];
  for (const s of suites) {
    const r = await runSuite(s);
    results.push(r);
    console.log(
      `✔ ${r.name.padEnd(36)} | ${r.rps.padStart(7)} req/s | p50: ${r.p50Ms.padStart(
        6
      )}ms | p95: ${r.p95Ms.padStart(6)}ms | ok: ${r.okCount}/${r.requests} (err: ${
        r.errCount
      })`
    );
  }
  console.log("\nDone.\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
