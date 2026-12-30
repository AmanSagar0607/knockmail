"use client";

import { useEffect, useId, useRef, useState } from "react";
import { LoaderCircleIcon, ShieldCheckIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RetentionOption } from "./retention-option";
import { Input } from "@/components/ui/input";
import { verificationLabels, type VerificationResult } from "@/lib/verification";

export function EmailVerifier({ persistenceEnabled = false, retentionHours = 24, reacherEnabled = false, initialEmail = "", smtpEnabled = false, compact = false }: {
  persistenceEnabled?: boolean; retentionHours?: number; reacherEnabled?: boolean; initialEmail?: string; smtpEnabled?: boolean; compact?: boolean;
}) {
  const id = useId();
  const [remember, setRemember] = useState(false);
  const [email, setEmail] = useState(initialEmail);
  const [mailboxCheck, setMailboxCheck] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<VerificationResult>();
  const [error, setError] = useState<{ message: string; field?: string }>();
  const [canceled, setCanceled] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const Heading = compact ? "h4" : "h2";
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => { if (compact) field.current?.focus(); }, [compact]);
  useEffect(() => { if (error?.field === "email") field.current?.focus(); }, [error]);
  useEffect(() => { if (canceled && !pending) field.current?.focus(); }, [canceled, pending]);
  const title = result ? verificationLabels[result.verificationStatus] : "";
  return <div className={compact ? "verifier-inline" : "finder-workspace"}>
    <section className="finder-search" aria-labelledby={id + "-heading"}>
      <div className="finder-panel-heading"><ShieldCheckIcon aria-hidden="true" /><Heading id={id + "-heading"}>Verify an email address</Heading></div>
      <p className="finder-intro">See which checks pass and what remains uncertain.</p>
      <form aria-busy={pending} onSubmit={async event => {
        event.preventDefault();
        if (controller.current) return;
        const active = new AbortController();
        controller.current = active;
        setPending(true); setResult(undefined); setError(undefined); setCanceled(false);
        try {
          const response = await fetch("/api/email-verifier", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, mailboxCheck, ...(remember && persistenceEnabled ? { remember: true, retentionHours } : {}) }),
            signal: AbortSignal.any([active.signal, AbortSignal.timeout(23_000)]),
          });
          const body = await response.json();
          if (!response.ok) setError({ message: body.message ?? "Verification could not be completed. Please try again.", field: body.field });
          else setResult(body);
        } catch {
          if (!active.signal.aborted) setError({ message: "Verification could not be completed. Check your connection and try again." });
        } finally {
          controller.current = null;
          setPending(false);
        }
      }}>
        <fieldset disabled={pending} className="finder-fields">
          <div className="finder-field">
            <label htmlFor={id + "-email"}>Email address to verify</label>
            <Input ref={field} id={id + "-email"} name="email" type="text" inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false}
              required maxLength={320} placeholder="name@company.com" value={email} onChange={event => { setEmail(event.target.value); setError(undefined); }}
              aria-invalid={error?.field === "email"} aria-describedby={error?.field === "email" ? id + "-error" : id + "-help"} />
            <p id={id + "-help"} className="finder-help">Checks address format, public mail routing and domain signals.</p>
          </div>
          <div className="verifier-mailbox-option">
            <label htmlFor={id + "-mailbox"}><input id={id + "-mailbox"} type="checkbox" checked={mailboxCheck} disabled={!smtpEnabled && !reacherEnabled}
              onChange={event => setMailboxCheck(event.target.checked)} aria-describedby={id + "-mailbox-help"} />Include a mailbox check</label>
            <p id={id + "-mailbox-help"} className="finder-help">{reacherEnabled ? "Sends this address to the operator-configured Reacher backend, which may contact mail servers. Its report does not confirm ownership or delivery." : smtpEnabled
              ? "Contacts the domain’s mail server with this address and a random comparison address. No email message is sent."
              : "Mailbox probing is disabled by this operator. Domain checks remain available."}</p>
          </div>
          <RetentionOption enabled={persistenceEnabled} checked={remember} onChange={setRemember} hours={retentionHours} />
          <Button type="submit" className="finder-submit">{pending ? <LoaderCircleIcon aria-hidden="true" className="motion-safe:animate-spin" /> : <ShieldCheckIcon aria-hidden="true" />}{pending ? "Checking address…" : "Verify email"}</Button>
        </fieldset>
        {pending && <button type="button" className="finder-cancel" onClick={() => { setCanceled(true); controller.current?.abort(); }}>Cancel verification</button>}
        {error && <p id={id + "-error"} role="alert" className="finder-error">{error.message}</p>}
        <p className="finder-privacy">Addresses and results are not saved unless you choose to keep them. Verification does not send an email or establish consent to contact.</p>
      </form>
    </section>
    <section className="finder-results" aria-labelledby={id + "-results"} aria-busy={pending}>
      <div className="finder-results-header"><Heading id={id + "-results"}>Verification results</Heading><span>Independent checks</span></div>
      <p className="sr-only" role="status" aria-live="polite">{pending ? "Checking the address. This can take up to 20 seconds." : canceled ? "Verification canceled. Your address is preserved." : result ? title : ""}</p>
      {pending ? <div className="finder-empty"><span className="finder-state-icon"><LoaderCircleIcon className="motion-safe:animate-spin" aria-hidden="true" /></span><h3>Checking the address</h3><p>DNS and optional mail-server checks can take up to 20 seconds.</p></div>
        : !result ? <div className="finder-empty"><span className="finder-state-icon"><ShieldCheckIcon aria-hidden="true" /></span><h3>{canceled ? "Verification canceled." : "Understand an address before you use it."}</h3><p>{canceled ? "Your address is preserved. You can start another check." : "Review syntax, mail routing and domain signals. Each check states what it can establish."}</p></div>
          : <div className="verifier-result">
            <div className="verifier-verdict" data-status={result.verificationStatus}><h3>{title}</h3><p className="verifier-address">{result.email.split("@")[0]}{result.email.includes("@") && <><wbr />@{result.email.slice(result.email.indexOf("@") + 1)}</>}</p>
              <p>{result.checks.mailbox.detail}</p><time dateTime={result.checkedAt}>Checked {new Date(result.checkedAt).toLocaleString()}</time></div>
            <dl className="verifier-check-list">
              <div><dt>Email syntax <span>{result.checks.syntax.status === "valid" ? "Valid" : result.checks.syntax.status === "invalid" ? "Invalid" : "Unsupported"}</span></dt><dd>{result.checks.syntax.detail}</dd></div>
              <div><dt>Domain mail routing <span>{({
                mx: "MX records found", implicit_mx: "Implicit MX", null_mx: "Does not receive mail", not_found: "Domain not found", no_address: "No mail route",
                temporary_failure: "Unknown", blocked: "Restricted", invalid_records: "Conflicting records", not_checked: "Not checked",
              } as const)[result.checks.dns.status]}</span></dt><dd>{result.checks.dns.detail}</dd></div>
              <div><dt>Disposable domain <span>{result.checks.disposable.status === "listed" ? "Listed" : result.checks.disposable.status === "not_listed" ? "Not listed" : "Not checked"}</span></dt><dd>{result.checks.disposable.detail} <a href={result.checks.disposable.sourceUrl} target="_blank" rel="noopener noreferrer">List snapshot<span className="sr-only"> (opens in a new tab)</span></a> · {new Date(result.checks.disposable.retrievedAt).toLocaleDateString()}</dd></div>
              <div><dt>Role address <span>{result.checks.role.status === "detected" ? "Detected" : result.checks.role.status === "not_detected" ? "Not detected" : "Not checked"}</span></dt><dd>{result.checks.role.detail}</dd></div>
              <div><dt>Mailbox check <span>{({ accepted: "Recipient accepted", rejected: "Recipient rejected", accept_all: "Accept-all", unknown: "Unknown", not_checked: "Not checked" } as const)[result.checks.mailbox.status]}</span></dt><dd>{result.checks.mailbox.detail}
                {result.checks.mailbox.server && <p className="mt-2 break-all">Server {result.checks.mailbox.server}{result.checks.mailbox.tls ? " · TLS" : ""}{result.checks.mailbox.smtpCode ? ` · SMTP ${result.checks.mailbox.smtpCode}${result.checks.mailbox.enhancedCode ? " " + result.checks.mailbox.enhancedCode : ""}` : ""}</p>}</dd></div>
              {result.reacher && <div><dt>Reacher report <span>{result.reacher.status.replaceAll("_", " ")}</span></dt><dd>{result.reacher.detail} Checked {new Date(result.reacher.checkedAt).toLocaleString()}.</dd></div>}
            </dl>
            {result.checks.dns.records.length > 0 && <details className="finder-coverage"><summary>Mail exchanger records ({result.checks.dns.records.length})</summary><ul>{result.checks.dns.records.map((record, index) => <li key={record.exchange + index}><span className="verifier-mx-priority">{record.priority}</span> <span className="break-all">{record.exchange}</span></li>)}</ul></details>}
            <div className="finder-limitations"><h3>Check limitations</h3><ul>{result.limitations.map(limitation => <li key={limitation}>{limitation}</li>)}</ul></div>
          </div>}
    </section>
  </div>;
}
