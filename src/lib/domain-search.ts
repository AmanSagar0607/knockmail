import type { DiscoveryEvidence } from "./discovery";
import type { AddressKind } from "./address-kind";

export type DomainContact = {
  email: string;
  domain: string;
  kind: AddressKind;
  discoveryMethod: "publicly_found";
  verificationStatus: "not_checked";
  checks: { syntax: "valid"; mailbox: "not_checked" };
  evidence: DiscoveryEvidence[];
  checkedAt: string;
  limitations: string[];
};
export type DomainSearchResponse = {
  status: "found" | "not_found";
  domain: string;
  results: DomainContact[];
  sourcesChecked: { url: string; observedAt: string }[];
  checkedAt: string;
  coverage: {
    pagesChecked: number; pagesAttempted: number; pageLimit: number; resultLimit: number;
    resultLimitReached: boolean; incomplete: boolean;
  };
  limitations: string[];
};
