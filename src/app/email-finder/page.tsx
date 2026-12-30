import { requireSession } from "@/server/session";
import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { getRuntimeConfig } from "@/server/runtime-config";
import { featureAvailable } from "@/server/config-schema";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { EmailFinder } from "@/components/email-finder";
import { ApplicationNavigation } from "@/components/application-navigation";

export const metadata: Metadata = {
  title: "Email finder · KnockMail",
  description: "Find published professional email addresses on public company pages and review their sources and check limitations.",
  robots: { index: false, follow: false },
};

async function FinderPage() {
  await connection();
  const config = getRuntimeConfig();
  if (!featureAvailable(config, "EMAIL_FINDER")) notFound();
  await requireSession("/email-finder");
  return <><SiteHeader /><main id="main" className="finder-main page-container">
    <div className="finder-page-heading"><p>Email discovery</p><h1>Find your next <em>introduction.</em></h1><span>Professional contact information, with the public sources to back it up.</span></div>
    <ApplicationNavigation finder verifier={featureAvailable(config, "EMAIL_VERIFIER")} domainSearch={featureAvailable(config, "DOMAIN_SEARCH")} active="finder" />
    <EmailFinder persistenceEnabled={config.discovery.persistence} jobsEnabled={config.discovery.jobs} retentionHours={config.discovery.retentionHours} reacherEnabled={config.verification.reacher.enabled} tinyFishEnabled={!!process.env.TINYFISH_API_KEY?.trim()} hasDataEnabled={!!process.env.HASDATA_API_KEY?.trim()} companyEnabled={featureAvailable(config, "COMPANY_SEARCH")} verifierEnabled={featureAvailable(config, "EMAIL_VERIFIER")} smtpEnabled={config.verification.smtpEnabled} />
  </main><SiteFooter githubUrl={config.githubUrl} /></>;
}
export default function Page() {
  return <Suspense fallback={<main id="main" className="page-container p-6">Loading email finder…</main>}><FinderPage /></Suspense>;
}
