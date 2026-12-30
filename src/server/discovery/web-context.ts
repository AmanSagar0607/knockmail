import { auth } from "@/lib/auth";
import { isIP } from "node:net";
import { getRuntimeConfig } from "../runtime-config";
import { featureAvailable } from "../config-schema";
import { HttpError } from "../http";

export async function discoveryWebContext(request: Request, feature: "EMAIL_FINDER" | "EMAIL_VERIFIER" | "DOMAIN_SEARCH" | "ACCOUNT" = "EMAIL_FINDER") {
  const config = getRuntimeConfig();
  if (feature !== "ACCOUNT" && !featureAvailable(config, feature)) throw new HttpError(404, "This tool is unavailable.");
  if (request.headers.get("sec-fetch-site") === "cross-site" || (request.method !== "GET" && request.headers.get("origin") !== config.origin))
    throw new HttpError(403, "Submit this request from KnockMail.");
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) throw new HttpError(401, "Log in to continue.");
  const caller = config.ipHeader ? request.headers.get(config.ipHeader)?.trim() : undefined;
  if (config.ipHeader && (!caller || !isIP(caller))) throw new HttpError(400, "Request could not be accepted.");
  return { config, userId: session.user.id, caller, signal: request.signal };
}
