import { z } from "zod";
import { authorized } from "@/server/admin-auth";
import { getConfig } from "@/server/config";
import { DiscoveryStore } from "@/server/discovery/store";
import { normalizeDomain } from "@/server/discovery/schema";
import { canonical } from "@/server/discovery/extract";
import { inspectSyntax } from "@/server/verification/schema";
import { HttpError, jsonResponse, readJson } from "@/server/http";

async function mutate(request: Request, remove: boolean) {
  const config = getConfig();
  if (!authorized(request, config.adminToken)) return jsonResponse({ message: "Unauthorized." }, 401);
  if (request.headers.has("origin") && request.headers.get("origin") !== config.origin) return jsonResponse({ message: "Origin is not allowed." }, 403);
  try {
    const parsed = z.object({ kind: z.enum(["domain", "email", "person"]), value: z.string().trim().min(1).max(420), domain: z.string().max(253).optional() }).strict().safeParse(await readJson(request));
    if (!parsed.success) throw new HttpError(400, "Provide a valid suppression target.");
    const { kind, value, domain } = parsed.data;
    const target = kind === "domain" ? normalizeDomain(value) : kind === "email" ? inspectSyntax(value).status === "valid" ? inspectSyntax(value).email : null
      : domain && normalizeDomain(domain) && canonical(value) ? canonical(value) + "@" + normalizeDomain(domain) : null;
    if (!target) throw new HttpError(400, "Provide a valid domain, email, or person and company domain.");
    const store = new DiscoveryStore(config.databasePath);
    try { if (remove) store.unsuppress(kind, target); else store.suppress(kind, target); }
    finally { store.close(); }
    return jsonResponse({ updated: true });
  } catch (error) { return jsonResponse({ message: error instanceof HttpError ? error.message : "Suppression could not be updated." }, error instanceof HttpError ? error.status : 503); }
}
export const POST = (request: Request) => mutate(request, false);
export const DELETE = (request: Request) => mutate(request, true);
