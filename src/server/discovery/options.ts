import { z } from "zod";

export function discoveryOptions(env: Record<string, string | undefined>) {
  const enabled = (key: string) => z.enum(["true", "false"]).parse(env[key] ?? "false") === "true";
  const persistence = enabled("DISCOVERY_PERSISTENCE_ENABLED");
  const jobs = enabled("DISCOVERY_JOBS_ENABLED");
  if (jobs && !persistence) throw new Error("DISCOVERY_JOBS_ENABLED requires DISCOVERY_PERSISTENCE_ENABLED");
  const retentionHours = z.coerce.number().int().min(1).max(168).parse(env.DISCOVERY_RETENTION_HOURS ?? 24);
  const providerConcurrency = z.coerce.number().int().min(1).max(3).parse(env.DISCOVERY_PROVIDER_CONCURRENCY ?? 2);
  return { persistence, jobs, retentionHours, providerConcurrency };
}
