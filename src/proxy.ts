import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Health checks stay exempt from rate limiting
  if (pathname === "/api/health") {
    const res = NextResponse.next();
    res.headers.set("X-Edge-Region", process.env.VERCEL_REGION || "local");
    return res;
  }

  const forwarded = request.headers.get("x-forwarded-for");
  const clientIp =
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "127.0.0.1";

  const isChat = pathname.startsWith("/api/chat");
  const limit = isChat ? 300 : 600; // per minute per client IP
  const rl = checkRateLimit(`${clientIp}:${isChat ? "chat" : "read"}`, limit);

  if (!rl.allowed) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((rl.resetAt - Date.now()) / 1000)
    );
    return NextResponse.json(
      {
        error: "Rate limit exceeded. Please retry shortly.",
        retryAfterSeconds: retryAfterSec,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSec),
          "X-RateLimit-Limit": String(rl.limit),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": String(Math.ceil(rl.resetAt / 1000)),
        },
      }
    );
  }

  const response = NextResponse.next();
  response.headers.set("X-Edge-Region", process.env.VERCEL_REGION || "local");
  response.headers.set("X-RateLimit-Limit", String(rl.limit));
  response.headers.set("X-RateLimit-Remaining", String(rl.remaining));
  response.headers.set(
    "X-RateLimit-Reset",
    String(Math.ceil(rl.resetAt / 1000))
  );
  response.headers.set("X-Content-Type-Options", "nosniff");
  return response;
}

export const config = {
  matcher: "/api/:path*",
};
