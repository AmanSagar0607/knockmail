import { isIP } from "node:net";
import { auth } from "@/lib/auth";
import { featureAvailable } from "@/server/config-schema";
import { getRuntimeConfig } from "@/server/runtime-config";
import { HttpError, jsonResponse, readJson } from "@/server/http";
import { SearchInputError } from "./schema";
import { IndexRateLimitError } from "./store";
import { searchIndex } from "./service";

export async function indexedSearchRequest(request: Request, kind: "person" | "company") {
  const started = performance.now();
  try {
    const config = getRuntimeConfig();
    if (!featureAvailable(config, "PEOPLE_SEARCH")) return jsonResponse({ message: "Indexed search is unavailable on this instance." }, 404);
    if (request.headers.get("origin") !== config.origin || request.headers.get("sec-fetch-site") === "cross-site") return jsonResponse({ message: "Origin is not allowed." }, 403);
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) return jsonResponse({ message: "Log in to use indexed search." }, 401);
    if (config.ipHeader) {
      const caller = request.headers.get(config.ipHeader)?.trim();
      if (!caller || !isIP(caller)) return jsonResponse({ message: "Request could not be accepted." }, 400);
    }
    const result = searchIndex(await readJson(request), kind, { config, userId: session.user.id, signal: request.signal });
    return jsonResponse({ ...result, timing: { ...result.timing, serverMs: Math.round((performance.now() - started) * 100) / 100 } });
  } catch (error) {
    if (error instanceof SearchInputError || error instanceof HttpError) return jsonResponse({ message: error.message }, error.status);
    if (error instanceof IndexRateLimitError) return jsonResponse({ message: error.message }, 429, { "Retry-After": String(error.retryAfter) });
    return jsonResponse({ message: "Indexed search is temporarily unavailable." }, 503);
  }
}
