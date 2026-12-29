import { z } from "zod";
import { getConfig } from "@/server/config";
import { getRuntimeConfig } from "@/server/runtime-config";
import { authorized } from "@/server/admin-auth";
import { featureAvailable } from "@/server/config-schema";
import { HttpError, jsonResponse, readJson } from "@/server/http";
import { openWaitlist, SettingsConflictError } from "@/server/waitlist/store";

export async function GET(request: Request) {
  const config = getConfig();
  if (!authorized(request, config.adminToken)) return jsonResponse({ message: "Unauthorized." }, 401);
  try {
    const store = openWaitlist(config.databasePath);
    try {
      const effective = getRuntimeConfig();
      return jsonResponse({
        ...store.releaseSettings(), configuredMode: config.mode, effectiveMode: effective.mode,
        signupEnabled: featureAvailable(effective, "WAITLIST"), waitlistCount: store.count(),
        publicExperienceReady: featureAvailable(effective, "EMAIL_FINDER") || featureAvailable(effective, "EMAIL_VERIFIER") || featureAvailable(effective, "DOMAIN_SEARCH"),
        operatorPinned: config.mode === "maintenance" || config.mode === "private_beta",
      });
    } finally { store.close(); }
  } catch { return jsonResponse({ message: "Settings are temporarily unavailable." }, 503); }
}

export async function PATCH(request: Request) {
  const config = getConfig();
  if (!authorized(request, config.adminToken)) return jsonResponse({ message: "Unauthorized." }, 401);
  if (request.headers.has("origin") && request.headers.get("origin") !== config.origin) return jsonResponse({ message: "Origin is not allowed." }, 403);
  if (config.mode === "maintenance" || config.mode === "private_beta") {
    return jsonResponse({ message: "Release mode is pinned by APP_RELEASE_MODE. Change that environment setting and restart first." }, 409);
  }
  try {
    const parsed = z.object({ mode: z.enum(["waitlist", "public", "maintenance"]), version: z.number().int().nonnegative() }).strict().safeParse(await readJson(request));
    if (!parsed.success) return jsonResponse({ message: "Choose waitlist, public or maintenance and provide the current version." }, 400);
    const store = openWaitlist(config.databasePath);
    try {
      const settings = store.setReleaseMode(parsed.data.mode, parsed.data.version);
      console.info("release_mode_updated", { mode: settings.mode, version: settings.version });
      return jsonResponse({ ...settings, message: "Release mode saved. Visitors see the change on their next request." });
    } finally { store.close(); }
  } catch (error) {
    if (error instanceof SettingsConflictError) return jsonResponse({ message: error.message }, 409);
    if (error instanceof HttpError) return jsonResponse({ message: error.message }, error.status);
    return jsonResponse({ message: "Settings could not be saved." }, 503);
  }
}
