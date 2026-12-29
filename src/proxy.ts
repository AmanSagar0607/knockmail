import { NextResponse, type NextRequest } from "next/server";
import { featureAvailable } from "@/server/config-schema";
import { getRuntimeConfig } from "@/server/runtime-config";

// Deny before a streamed page can commit a 200 response. The page and service also enforce policy.
export function proxy(request: NextRequest) {
  const domainSearch = request.nextUrl.pathname.startsWith("/domain-search");
  const verifier = request.nextUrl.pathname.startsWith("/email-verifier");
  if (!featureAvailable(getRuntimeConfig(), domainSearch ? "DOMAIN_SEARCH" : verifier ? "EMAIL_VERIFIER" : "EMAIL_FINDER")) {
    return new NextResponse(`${domainSearch ? "Domain search" : verifier ? "Email verification" : "Email discovery"} is unavailable on this instance.`, {
      status: 404, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" },
    });
  }
  return NextResponse.next();
}

export const config = { matcher: ["/email-finder/:path*", "/email-verifier/:path*", "/domain-search/:path*"] };
