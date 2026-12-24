import { isIP } from "node:net";
import { getRuntimeConfig } from "@/server/runtime-config";
import { featureAvailable } from "@/server/config-schema";
import { HttpError, jsonResponse, readJson } from "@/server/http";
import { signupSchema } from "@/server/waitlist/schema";
import { openWaitlist, RateLimitError } from "@/server/waitlist/store";

const accepted = { message: "Your signup is recorded. We’ll email you when KnockMail opens. No confirmation email is sent right now." };

export async function POST(request: Request) {
  try {
    const config = getRuntimeConfig();
    if (!featureAvailable(config, "WAITLIST")) return jsonResponse({ message: "Waitlist signup is currently closed." }, 503);
    if (request.headers.get("origin") !== config.origin || request.headers.get("sec-fetch-site") === "cross-site") {
      return jsonResponse({ message: "Submit this form from the KnockMail website." }, 403);
    }
    let ip: string | undefined;
    if (config.ipHeader) {
      ip = request.headers.get(config.ipHeader)?.trim();
      if (!ip || !isIP(ip)) return jsonResponse({ message: "Request could not be accepted." }, 400);
    }
    const parsed = signupSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      return jsonResponse({ message: "Enter a valid email, accept the privacy notice, and keep the referral source under 120 characters.", field }, 400);
    }
    const store = openWaitlist(config.databasePath);
    try {
      store.consumeQuota(parsed.data.email, ip);
      if (!parsed.data.website) store.signup(parsed.data);
    } finally { store.close(); }
    return jsonResponse(accepted, 202);
  } catch (error) {
    if (error instanceof RateLimitError) return jsonResponse({ message: "Too many signup attempts. Please try again later." }, 429, { "Retry-After": String(error.retryAfter) });
    if (error instanceof HttpError) return jsonResponse({ message: error.message }, error.status);
    // Never log the request body, address or raw database errors.
    console.error("waitlist_signup_unavailable");
    return jsonResponse({ message: "Signup is temporarily unavailable. Your details were not confirmed; please try again later." }, 503);
  }
}
