import { z } from "zod";
import { getRuntimeConfig } from "@/server/runtime-config";
import { authorized } from "@/server/admin-auth";
import { HttpError, jsonResponse, readJson } from "@/server/http";
import { csvCell, openWaitlist } from "@/server/waitlist/store";

export async function GET(request: Request) {
  const config = getRuntimeConfig();
  if (config.mode === "maintenance") return jsonResponse({ message: "Maintenance in progress." }, 503);
  if (!authorized(request, config.adminToken)) return jsonResponse({ message: "Unauthorized." }, 401);
  try {
    const store = openWaitlist(config.databasePath);
    try {
      const params = new URL(request.url).searchParams;
      if (params.get("format") === "json") {
        const parsed = z.coerce.number().int().min(1).max(10000).safeParse(params.get("page") ?? 1);
        if (!parsed.success) return jsonResponse({ message: "Invalid page." }, 400);
        const count = store.count();
        return jsonResponse({ entries: store.listRows(parsed.data), count, page: parsed.data, pageSize: 25, hasMore: parsed.data * 25 < count });
      }
      const rows = store.exportRows();
      const csv = ["email,created_at,privacy_version,referral_source", ...rows.map(row => [row.email, row.created_at, row.privacy_version, row.referral_source].map(csvCell).join(","))].join("\r\n");
      console.info("waitlist_admin_export", { rows: rows.length });
      return new Response(csv, { headers: {
        "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "no-store",
        "Content-Disposition": 'attachment; filename="knockmail-waitlist.csv"',
        "X-Content-Type-Options": "nosniff",
      } });
    } finally { store.close(); }
  } catch {
    return jsonResponse({ message: "Export is temporarily unavailable." }, 503);
  }
}

export async function DELETE(request: Request) {
  const config = getRuntimeConfig();
  if (config.mode === "maintenance") return jsonResponse({ message: "Maintenance in progress." }, 503);
  if (!authorized(request, config.adminToken)) return jsonResponse({ message: "Unauthorized." }, 401);
  try {
    const parsed = z.object({ email: z.string().trim().toLowerCase().max(254).pipe(z.email()) }).strict().safeParse(await readJson(request));
    if (!parsed.success) return jsonResponse({ message: "Enter a valid email address." }, 400);
    const store = openWaitlist(config.databasePath);
    try { store.remove(parsed.data.email); } finally { store.close(); }
    console.info("waitlist_admin_remove");
    return jsonResponse({ message: "Removal processed." });
  } catch (error) {
    if (error instanceof HttpError) return jsonResponse({ message: error.message }, error.status);
    return jsonResponse({ message: "Removal is temporarily unavailable." }, 503);
  }
}
