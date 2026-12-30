import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireSession } from "@/server/session";
import { featureAvailable } from "@/server/config-schema";
import { getRuntimeConfig } from "@/server/runtime-config";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { AccountSettings } from "@/components/account-settings";
import { SignOutButton } from "@/components/sign-out-button";

export const metadata: Metadata = { title: "Your account · KnockMail", robots: { index: false, follow: false } };
async function Account() {
  const { user } = await requireSession();
  const config = getRuntimeConfig();
  const finder = featureAvailable(config, "EMAIL_FINDER");
  const verifier = featureAvailable(config, "EMAIL_VERIFIER");
  const domainSearch = featureAvailable(config, "DOMAIN_SEARCH");
  return <><SiteHeader /><main id="main" className="page-container min-w-0 flex-1 py-8 sm:py-12"><div className="mx-auto min-w-0 max-w-4xl">
    <header className="border-b border-border pb-8"><p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Your account</p><h1 className="mt-3 text-3xl font-medium tracking-tight sm:text-4xl">Account settings</h1><p className="mt-3 text-sm leading-6 text-muted-foreground">Manage your profile and keep your account secure.</p></header>
    <AccountSettings initialName={user.name} email={user.email} />
    <section aria-label="Account navigation" className="flex flex-wrap items-start justify-between gap-6 border-t border-border py-8">
      <div className="grid gap-3 text-sm"><Link href="/discovery-history" className="underline underline-offset-4">Review or delete saved discovery data</Link>{finder && <Link href="/email-finder" className="underline underline-offset-4">Open email finder →</Link>}{verifier && <Link href="/email-verifier" className="underline underline-offset-4">Open email verifier →</Link>}{domainSearch && <Link href="/domain-search" className="underline underline-offset-4">Open domain search →</Link>}</div>
      <SignOutButton />
    </section>
  </div></main><SiteFooter /></>;

}
export default function Page() { return <Suspense fallback={<main id="main" className="page-container p-6">Loading account…</main>}><Account /></Suspense>; }
