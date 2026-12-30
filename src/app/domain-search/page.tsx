import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { requireSession } from "@/server/session";
import { getRuntimeConfig } from "@/server/runtime-config";
import { featureAvailable } from "@/server/config-schema";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ApplicationNavigation } from "@/components/application-navigation";
import { DomainSearch } from "@/components/domain-search";

export const metadata: Metadata = { title: "Domain search · KnockMail", description: "Find addresses published on a company's public website and review their source evidence.", robots: { index: false, follow: false } };
async function SearchPage() {
  await connection();
  const config = getRuntimeConfig();
  if (!featureAvailable(config, "DOMAIN_SEARCH")) notFound();
  await requireSession("/domain-search");
  return <><SiteHeader /><main id="main" className="finder-main page-container">
    <div className="finder-page-heading"><p>Domain search</p><h1>Find the addresses <em>a company publishes.</em></h1><span>A domain, a bounded search of its public website, and a source for every returned address.</span></div>
    <ApplicationNavigation finder={featureAvailable(config, "EMAIL_FINDER")} verifier={featureAvailable(config, "EMAIL_VERIFIER")} domainSearch active="domain" />
    <DomainSearch persistenceEnabled={config.discovery.persistence} retentionHours={config.discovery.retentionHours} reacherEnabled={config.verification.reacher.enabled} verifierEnabled={featureAvailable(config, "EMAIL_VERIFIER")} smtpEnabled={config.verification.smtpEnabled} />
  </main><SiteFooter githubUrl={config.githubUrl} /></>;
}
export default function Page() { return <Suspense fallback={<main id="main" className="page-container p-6">Loading domain search…</main>}><SearchPage /></Suspense>; }
