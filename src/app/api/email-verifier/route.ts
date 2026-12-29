import { isIP } from "node:net";
import { auth } from "@/lib/auth";
import { getRuntimeConfig } from "@/server/runtime-config";
import { featureAvailable } from "@/server/config-schema";
import { HttpError, jsonResponse, readJson } from "@/server/http";
import { RateLimitError } from "@/server/waitlist/store";
import { VerificationInputError, verifyProfessionalEmail } from "@/server/verification/service";

export async function GET() {
  if (!featureAvailable(getRuntimeConfig(), "EMAIL_VERIFIER")) return jsonResponse({ message: "Email verification is unavailable on this instance." }, 404);
  return jsonResponse({ message: "Submit an address from the email verifier." }, 405, { Allow: "POST" });
}
export async function POST(request: Request) {
  try {
    const config = getRuntimeConfig();
    if (!featureAvailable(config, "EMAIL_VERIFIER")) return jsonResponse({ message: "Email verification is unavailable on this instance." }, 404);
    if (request.headers.get("origin") !== config.origin || request.headers.get("sec-fetch-site") === "cross-site") return jsonResponse({ message: "Submit verification checks from the KnockMail website." }, 403);
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) return jsonResponse({ message: "Log in to use email verification." }, 401);
    const caller = config.ipHeader ? request.headers.get(config.ipHeader)?.trim() : undefined;
    if (config.ipHeader && (!caller || !isIP(caller))) return jsonResponse({ message: "Request could not be accepted." }, 400);
    return jsonResponse(await verifyProfessionalEmail(await readJson(request), { config, userId: session.user.id, caller, signal: request.signal }));
  } catch (error) {
    if (error instanceof VerificationInputError) return jsonResponse({ message: error.message, field: error.field }, error.status);
    if (error instanceof RateLimitError) return jsonResponse({ message: "Verification limit reached. Please try again later." }, 429, { "Retry-After": String(error.retryAfter) });
    if (error instanceof HttpError) return jsonResponse({ message: error.message }, error.status);
    return jsonResponse({ message: "Verification is temporarily unavailable. Please try again later." }, 503);
  }
}
