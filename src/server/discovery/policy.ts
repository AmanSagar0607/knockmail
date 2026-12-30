import type { AppConfig } from "../config-schema";
import { HttpError } from "../http";
import { DiscoveryStore } from "./store";

export function retentionVersion(config: AppConfig, owner: string) {
  const store = new DiscoveryStore(config.databasePath);
  try { return store.ownerVersion(owner); } finally { store.close(); }
}

export function assertDiscoveryAllowed(config: AppConfig, domain: string, fullName?: string, email?: string) {
  const store = new DiscoveryStore(config.databasePath);
  try {
    if (store.isSuppressed("domain", domain) || (fullName && store.isSuppressed("person", store.personKey(fullName, domain))) ||
      (email && store.isSuppressed("email", email))) throw new HttpError(403, "This contact or domain is unavailable on this instance.");
  } finally { store.close(); }
}
export function filterSuppressed<T extends { email: string }>(config: AppConfig, rows: T[], domain: string, fullName?: string) {
  const store = new DiscoveryStore(config.databasePath);
  try {
    if (store.isSuppressed("domain", domain) || (fullName && store.isSuppressed("person", store.personKey(fullName, domain)))) return [];
    return rows.filter(row => !store.isSuppressed("email", row.email));
  } finally { store.close(); }
}
