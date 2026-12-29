import { auth } from "@/lib/auth";
import { isIP } from "node:net";
import { featureAvailable } from "@/server/config-schema";
import { getRuntimeConfig } from "@/server/runtime-config";
import { DiscoveryInputError, findCompanies, findProfessionalEmail } from "@/server/discovery/service";
import { HttpError, jsonResponse, readJson } from "@/server/http";
import { RateLimitError } from "@/server/waitlist/store";

export async function GET() {
  if (!featureAvailable(getRuntimeConfig(), "EMAIL_FINDER")) return jsonResponse({ message: "Email discovery is unavailable on this instance." }, 404);
  return jsonResponse({ message: "Submit searches from the email finder form." }, 405, { Allow: "POST" });
}

export async function POST(request: Request) {
  try {
    const config = getRuntimeConfig();
    if (!featureAvailable(config, "EMAIL_FINDER")) return jsonResponse({ message: "Email discovery is unavailable on this instance." }, 404);
    if (request.headers.get("origin") !== config.origin || request.headers.get("sec-fetch-site") === "cross-site") {
      return jsonResponse({ message: "Submit searches from the KnockMail website." }, 403);
    }
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) return jsonResponse({ message: "Log in to use email discovery." }, 401);
    const caller = config.ipHeader ? request.headers.get(config.ipHeader)?.trim() : undefined;
    if (config.ipHeader && (!caller || !isIP(caller))) return jsonResponse({ message: "Request could not be accepted." }, 400);
    const input = await readJson(request);
    const context = { config, userId: session.user.id, caller, signal: request.signal };
    if (input && typeof input === "object" && "action" in input && input.action === "companies") {
      return jsonResponse(await findCompanies(input, context));
    }
    return jsonResponse(await findProfessionalEmail(input, context));
  } catch (error) {
    if (error instanceof DiscoveryInputError) return jsonResponse({ message: error.message, field: error.field }, error.status);
    if (error instanceof RateLimitError) return jsonResponse({ message: "Search limit reached. Please try again later." }, 429, { "Retry-After": String(error.retryAfter) });
    if (error instanceof HttpError) return jsonResponse({ message: error.message }, error.status);
    // Contact queries and fetched content must never be logged.
    return jsonResponse({ message: "Discovery is temporarily unavailable. Please try again later." }, 503);
  }
}
