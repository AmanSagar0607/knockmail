import { checkWithReacher, type ReacherSettings } from "./reacher";
import type { VerificationResult } from "@/lib/verification";
import { inspectSyntax } from "./schema";
import { addressSignals } from "./signals";
import { inspectMailRouting, type MailDnsDependencies } from "./dns";
import { probeMailbox, type SmtpDependencies } from "../network/smtp";

export type VerificationOptions = { reacher?: ReacherSettings; smtpEnabled: boolean; helo: string; from: string; requireTLS: boolean };
export type VerificationDependencies = {
  reacherFetch?: typeof fetch;
  dns?: MailDnsDependencies;
  smtp?: SmtpDependencies;
  now?: () => Date;
};

export async function runVerification(email: string, mailboxRequested: boolean, options: VerificationOptions, signal: AbortSignal, dependencies: VerificationDependencies = {}): Promise<VerificationResult> {
  const syntax = inspectSyntax(email);
  const result: VerificationResult = {
    email: syntax.email, domain: syntax.domain, verificationStatus: syntax.status === "invalid" ? "invalid" : syntax.status === "unsupported" ? "unknown" : "not_checked",
    checkedAt: (dependencies.now?.() ?? new Date()).toISOString(),
    checks: {
      syntax: { status: syntax.status, detail: syntax.detail },
      dns: { status: "not_checked", detail: "Domain routing was not checked.", records: [] },
      ...addressSignals(syntax.email, syntax.domain),
      mailbox: { status: "not_checked", detail: "No mailbox connection was made." },
    },
    limitations: ["A verification result describes checks at this time. It does not establish ownership, consent to contact, inbox placement or guaranteed delivery.", "Disposable-domain and role-address signals are informational and do not make a working address invalid.", "No email message is sent by this verifier."],
  };
  if (syntax.status !== "valid" || !syntax.domain) return result;
  const routing = await inspectMailRouting(syntax.domain, signal, dependencies.dns);
  result.checks.dns = routing.check;
  if (["null_mx", "not_found", "no_address"].includes(routing.check.status)) {
    result.verificationStatus = "invalid";
    result.checks.mailbox.detail = "No mailbox check was attempted because the domain has no usable mail route.";
  } else if (!["mx", "implicit_mx"].includes(routing.check.status)) {
    result.verificationStatus = "unknown";
    result.checks.mailbox.detail = "Domain checks were inconclusive, so no mailbox connection was made.";
  } else if (mailboxRequested && options.reacher?.enabled) {
    result.reacher = await checkWithReacher(syntax.email, options.reacher, signal, dependencies.reacherFetch);
    result.verificationStatus = result.reacher.status === "accept_all" ? "accept_all" : "unknown";
    result.checks.mailbox = { status: result.reacher.status === "accept_all" ? "accept_all" : "unknown", detail: result.reacher.detail };
    result.limitations.push("The opted-in address was sent to the operator-configured Reacher backend. Its reported result does not establish identity or inbox placement.");
  } else if (mailboxRequested && options.smtpEnabled) {
    result.checks.mailbox = await probeMailbox(syntax.email, routing.destinations, options, signal, dependencies.smtp);
    result.verificationStatus = ({
      accepted: "verified", rejected: "invalid", accept_all: "accept_all", unknown: "unknown", not_checked: "not_checked",
    } as const)[result.checks.mailbox.status];
  } else {
    result.checks.mailbox.detail = (options.smtpEnabled || options.reacher?.enabled)
      ? "Mailbox probing was not requested. Mail records alone cannot confirm this mailbox."
      : "Mailbox probing is disabled by this operator. Mail records alone cannot confirm this mailbox.";
  }
  if (result.checks.mailbox.status === "accept_all") result.limitations.push("An accept-all response does not establish that this particular mailbox exists.");
  result.checkedAt = (dependencies.now?.() ?? new Date()).toISOString();
  return result;
}
