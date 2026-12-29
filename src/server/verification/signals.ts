import snapshot from "./data/disposable-domains.json";
import type { VerificationResult } from "@/lib/verification";
import { addressKind } from "@/lib/address-kind";

const disposableDomains = new Set<string>(snapshot.domains);

export function addressSignals(email: string, domain: string | null): Pick<VerificationResult["checks"], "disposable" | "role"> {
  let matchedDomain: string | undefined;
  if (domain) {
    const labels = domain.split(".");
    while (labels.length >= 2) {
      if (disposableDomains.has(labels.join("."))) { matchedDomain = labels.join("."); break; }
      labels.shift();
    }
  }
  const role = domain ? addressKind(email) === "role" : false;
  return {
    disposable: {
      status: !domain ? "not_checked" : matchedDomain ? "listed" : "not_listed",
      ...(matchedDomain ? { matchedDomain } : {}), sourceUrl: snapshot.metadata.sourceUrl,
      revision: snapshot.metadata.revision, retrievedAt: snapshot.metadata.retrievedAt,
      detail: !domain ? "A usable domain is needed for this check." : matchedDomain
        ? "The domain appears in the bundled disposable-domain list. A listed address can still receive mail."
        : "The domain is absent from this snapshot. This does not establish that it is permanent or trustworthy.",
    },
    role: {
      status: !domain ? "not_checked" : role ? "detected" : "not_detected",
      detail: role ? "The local part resembles a shared role address. It may be used by several people." : domain
        ? "No common role-address name was detected. This heuristic does not establish personal ownership."
        : "A usable address is needed for this check.",
    },
  };
}
