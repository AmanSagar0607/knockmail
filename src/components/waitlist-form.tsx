"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeftIcon, ArrowUpRightIcon, CheckIcon, LoaderCircleIcon, MailIcon } from "lucide-react";

const subscribe = () => () => {};

export function WaitlistForm() {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  const pendingRef = useRef(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ message: string; error: boolean; field?: string }>();
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [referralCode, setReferralCode] = useState("");
  const [referralView, setReferralView] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const restoreTrigger = useRef(false);
  const invalidField = result?.error ? result.field : undefined;
  useEffect(() => {
    if (invalidField) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [invalidField]);
  useEffect(() => {
    if (referralView) formRef.current?.querySelector<HTMLInputElement>("#referralSource")?.focus();
    else if (restoreTrigger.current) formRef.current?.querySelector<HTMLButtonElement>(".waitlist-referral-trigger")?.focus();
    restoreTrigger.current = false;
  }, [referralView]);
  if (result && !result.error) return <div role="status" aria-live="polite" className="space-y-3 rounded-xl border px-6 py-7 text-center">
    <span className="mx-auto grid size-10 place-items-center rounded-full bg-[var(--waitlist-action)] text-[var(--waitlist-action-foreground)]"><CheckIcon aria-hidden="true" className="size-5" /></span>
    <h3 className="text-xl font-semibold">You&apos;re on the list.</h3>
    <p className="text-sm leading-6 text-muted-foreground">We&apos;ll let you know when KnockMail opens its doors.</p>
  </div>;
  return <form ref={formRef} className="waitlist-form" aria-busy={pending} onChange={event => {
    if (invalidField && event.target instanceof HTMLInputElement && event.target.name === invalidField) setResult(undefined);
  }} onSubmit={async (event) => {
    event.preventDefault();
    if (pendingRef.current) return;
    pendingRef.current = true;
    const data = new FormData(event.currentTarget);
    setPending(true);
    setResult(undefined);
    try {
      const response = await fetch("/api/waitlist", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ email, consent, referralSource: referralCode, website: data.get("website") }),
      });
      const body = await response.json();
      if (!response.ok && body.field === "referralSource") setReferralView(true);
      setResult({ message: body.message ?? "Signup could not be confirmed. Please try again.", error: !response.ok, field: body.field });
    } catch {
      setResult({ message: "Signup could not be confirmed. Check your connection and try again.", error: true });
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }}>
    <fieldset disabled={!hydrated} className="min-w-0">
    <div className="waitlist-form-row">
      <label htmlFor="email" className="sr-only">Email address</label>
      <div className="waitlist-email-field"><MailIcon aria-hidden="true" /><Input id="email" name="email" type="email" required maxLength={254} autoComplete="email" placeholder="you@example.com" value={email} onChange={event => setEmail(event.target.value)}
        className="waitlist-email" aria-invalid={result?.error && result.field === "email"}
        aria-describedby={invalidField === "email" ? "signup-result" : "signup-help"} /></div>
      <Button type="submit" className="waitlist-submit" disabled={pending}>
        <span>{pending ? "Joining…" : "Join waitlist"}</span>
        {pending ? <LoaderCircleIcon className="motion-safe:animate-spin" aria-hidden="true" /> : <ArrowUpRightIcon aria-hidden="true" />}
      </Button>
    </div>
    {referralView && <div className="referral-code-view">
      <div className="referral-code-heading"><button type="button" className="referral-back" onClick={() => {
        restoreTrigger.current = true;
        setReferralView(false);
      }}><ArrowLeftIcon aria-hidden="true" />Back</button><label htmlFor="referralSource">Referral code <span>(optional)</span></label></div>
      <Input id="referralSource" name="referralSource" maxLength={120} autoComplete="off" placeholder="Enter referral code" value={referralCode} onChange={event => setReferralCode(event.target.value)}
        aria-invalid={invalidField === "referralSource"} aria-describedby={invalidField === "referralSource" ? "signup-result" : undefined} className="h-11" />
    </div>}
    <div hidden aria-hidden="true"><label htmlFor="website">Leave this field empty</label><input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" /></div>
    <label htmlFor="consent" className="waitlist-consent">
      <input id="consent" name="consent" type="checkbox" required checked={consent} onChange={event => setConsent(event.target.checked)}
        aria-invalid={invalidField === "consent"} aria-describedby={invalidField === "consent" ? "signup-result" : undefined} />
      <span>I agree to receive launch updates and have read the <Link href="/privacy" className="underline underline-offset-4">privacy notice</Link>.</span>
    </label>
    <p id="signup-help" className="sr-only">Join the waitlist for launch updates.</p>
    {!referralView && <button type="button" className="waitlist-referral-trigger" onClick={() => setReferralView(true)}>Have a referral? <span>(optional)</span></button>}
    </fieldset>
    <noscript>Enable JavaScript to join the waitlist.</noscript>
    <p id="signup-result" role="status" aria-live="polite" aria-atomic="true" className={result?.error ? "text-sm font-medium leading-6 text-destructive" : "sr-only"}>
      {pending ? "Saving your signup…" : result?.message}
    </p>
  </form>;
}
