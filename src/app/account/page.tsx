import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireSession } from "@/server/session";
import { featureAvailable } from "@/server/config-schema";
import { getRuntimeConfig } from "@/server/runtime-config";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { SignOutButton } from "@/components/sign-out-button";

export const metadata: Metadata = { title: "Your account · KnockMail", robots: { index: false, follow: false } };
async function Account() {
  const { user } = await requireSession();
  const config = getRuntimeConfig();
  const finder = featureAvailable(config, "EMAIL_FINDER");
  const verifier = featureAvailable(config, "EMAIL_VERIFIER");
  const domainSearch = featureAvailable(config, "DOMAIN_SEARCH");
  return <><SiteHeader /><main id="main" className="auth-main page-container"><section className="auth-panel" aria-labelledby="account-heading">
    <p className="auth-eyebrow">Your account</p><h1 id="account-heading">You’re in, {user.name}.</h1>
    <p className="auth-intro">You’re signed in to KnockMail.</p>
    <dl className="mb-8 grid gap-2 border-y border-border py-5"><dt className="text-sm text-muted-foreground">Email</dt><dd className="break-all">{user.email}</dd></dl>
    {finder ? <Link href="/email-finder" className="mb-6 inline-block underline underline-offset-4">Open email finder →</Link> : <p className="mb-6 text-sm leading-6 text-muted-foreground">Email finder is currently unavailable on this instance. Your account does not grant beta admission.</p>}
    {verifier && <p className="mb-6"><Link href="/email-verifier" className="underline underline-offset-4">Open email verifier →</Link></p>}
    {domainSearch && <p className="mb-6"><Link href="/domain-search" className="underline underline-offset-4">Open domain search →</Link></p>}
    <SignOutButton />
  </section></main><SiteFooter /></>;
}
export default function Page() { return <Suspense fallback={<main id="main" className="page-container p-6">Loading account…</main>}><Account /></Suspense>; }
