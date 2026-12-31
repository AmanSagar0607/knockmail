import { createHmac, randomBytes } from "node:crypto";
import { canonical } from "./extract";
import type { DiscoveryInput } from "./schema";
import { HttpError } from "../http";

const salt = randomBytes(32);
const pending = new Set<string>();
export async function exclusiveDiscovery<T>(owner: string, input: DiscoveryInput, run: () => Promise<T>) {
  const key = createHmac("sha256", salt).update(JSON.stringify([owner, canonical(input.fullName), input.domain,
    !!input.tinyFish, !!input.hasData, !!input.publicProfiles, !!input.bluesky, !!input.fast])).digest("hex");
  if (pending.has(key)) throw new HttpError(409, "This search is already running. Wait for it to finish before trying again.");
  pending.add(key);
  try { return await run(); } finally { pending.delete(key); }
}
