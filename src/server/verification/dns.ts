import { resolveMx } from "node:dns/promises";
import type { MailRoutingCheck } from "@/lib/verification";
import { abortable, isPublicAddress, validatedAddresses } from "../network/public-web";
import { publicMailHostname } from "./schema";

export type MailDestination = { hostname: string; addresses: { address: string; family: number }[] };
export type MailDnsDependencies = {
  mx?: (domain: string) => Promise<{ exchange: string; priority: number }[]>;
  addresses?: (hostname: string, signal: AbortSignal) => Promise<{ address: string; family: number }[]>;
};
export type DomainInspection = { check: MailRoutingCheck; destinations: MailDestination[] };
const code = (error: unknown) => (error as { code?: string }).code;

export async function inspectMailRouting(domain: string, signal: AbortSignal, dependencies: MailDnsDependencies = {}): Promise<DomainInspection> {
  const make = (status: MailRoutingCheck["status"], detail: string, records: MailRoutingCheck["records"] = [], destinations: MailDestination[] = []): DomainInspection =>
    ({ check: { status, detail, records }, destinations });
  if (signal.aborted) return make("temporary_failure", "Domain checks were canceled before resolution.");
  if (!publicMailHostname(domain)) return make("blocked", "Only public Internet mail domains can be checked.");
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(6000)]);
  const addresses = async (hostname: string) => {
    const timeout = AbortSignal.any([bounded, AbortSignal.timeout(2000)]);
    timeout.throwIfAborted();
    const records = await abortable((dependencies.addresses ?? validatedAddresses)(hostname, timeout), timeout);
    if (!records.length) throw Object.assign(new Error(), { code: "ENODATA" });
    if (records.length > 32 || records.some(item => !isPublicAddress(item.address) || ![4, 6].includes(item.family))) {
      throw Object.assign(new Error(), { code: "blocked" });
    }
    return records;
  };
  let records: MailRoutingCheck["records"];
  try {
    records = await abortable((dependencies.mx ?? resolveMx)(domain), bounded);
  } catch (error) {
    if (code(error) === "ENOTFOUND") return make("not_found", "DNS reports that this domain does not exist.");
    if (code(error) !== "ENODATA") return make("temporary_failure", "Mail records could not be resolved. A timeout or temporary DNS failure is inconclusive.");
    records = [];
  }
  if (records.length > 32) return make("invalid_records", "The DNS response exceeds the supported mail-record budget.");
  if (records.some(record => record.exchange === "." || record.exchange === "")) {
    if (records.length === 1 && records[0].priority === 0) return make("null_mx", "The domain publishes null MX, explicitly declaring that it does not receive email.", [{ exchange: ".", priority: 0 }]);
    return make("invalid_records", "Null MX is mixed with other mail records. This conflicting response is inconclusive.");
  }
  if (!records.length) {
    try {
      return make("implicit_mx", "No explicit MX record exists. Public domain addresses provide SMTP's implicit-MX fallback.", [], [{ hostname: domain, addresses: await addresses(domain) }]);
    } catch (error) {
      if (["ENOTFOUND", "ENODATA"].includes(code(error) ?? "")) return make("no_address", "No MX record or domain address was found to receive email.");
      return make(code(error) === "blocked" ? "blocked" : "temporary_failure", "The domain-address fallback could not be checked within public-network limits.");
    }
  }
  if (records.some(record => !publicMailHostname(record.exchange) || !Number.isInteger(record.priority) || record.priority < 0 || record.priority > 65535)) {
    return make("invalid_records", "The domain returned unsupported mail records. No mailbox connection was made.");
  }
  records = records.map(record => ({ ...record, exchange: publicMailHostname(record.exchange)! })).sort((a, b) => a.priority - b.priority);
  const destinations: MailDestination[] = [];
  let blocked = false;
  for (const record of records.slice(0, 3)) {
    try { destinations.push({ hostname: record.exchange, addresses: await addresses(record.exchange) }); }
    catch (error) { if (code(error) === "blocked") blocked = true; }
  }
  if (!destinations.length) return make(blocked ? "blocked" : "temporary_failure", "MX records exist, but no mail host could be resolved to safe public addresses.", records.slice(0, 10));
  return make("mx", "The domain publishes MX records with public mail hosts. This does not confirm the requested mailbox.", records.slice(0, 10), destinations);
}
