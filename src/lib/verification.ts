export type VerificationStatus = "verified" | "invalid" | "accept_all" | "unknown" | "not_checked";
export type MailRoutingStatus = "mx" | "implicit_mx" | "null_mx" | "not_found" | "no_address" | "temporary_failure" | "blocked" | "invalid_records" | "not_checked";
export type MailboxCheck = {
  status: "accepted" | "rejected" | "accept_all" | "unknown" | "not_checked";
  detail: string;
  server?: string;
  smtpCode?: number;
  enhancedCode?: string;
  tls?: boolean;
};
export type MailRoutingCheck = {
  status: MailRoutingStatus;
  detail: string;
  records: { exchange: string; priority: number }[];
};
export type VerificationResult = {
  reacher?: { provider: "reacher"; status: "reported_accepted" | "reported_rejected" | "accept_all" | "unknown"; checkedAt: string; detail: string };
  email: string;
  domain: string | null;
  verificationStatus: VerificationStatus;
  checkedAt: string;
  checks: {
    syntax: { status: "valid" | "invalid" | "unsupported"; detail: string };
    dns: MailRoutingCheck;
    disposable: { status: "listed" | "not_listed" | "not_checked"; matchedDomain?: string; sourceUrl: string; revision: string; retrievedAt: string; detail: string };
    role: { status: "detected" | "not_detected" | "not_checked"; detail: string };
    mailbox: MailboxCheck;
  };
  limitations: string[];
};
export const verificationLabels: Record<VerificationStatus, string> = {
  verified: "Accepted by mail server",
  invalid: "Invalid",
  accept_all: "Accept-all domain",
  unknown: "Could not determine",
  not_checked: "Mailbox not checked",
};
