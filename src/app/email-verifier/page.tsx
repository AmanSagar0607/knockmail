import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { getRuntimeConfig } from "@/server/runtime-config";
import { featureAvailable } from "@/server/config-schema";
import { requireSession } from "@/server/session";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { EmailVerifier } from "@/components/email-verifier";
import { ApplicationNavigation } from "@/components/application-navigation";

export const metadata: Metadata = { title: "Email verifier · KnockMail", description: "Check email syntax, public mail routing and domain signals, with optional bounded mailbox checks.", robots: { index: false, follow: false } };
async function Verifier() {
  await connection();
  const config = getRuntimeConfig();
  if (!featureAvailable(config, "EMAIL_VERIFIER")) notFound();
  await requireSession("/email-verifier");
  return <><SiteHeader /><main id="main" className="finder-main page-container">
    <div className="finder-page-heading"><p>Email verification</p><h1>Know what an address <em>can tell you.</em></h1><span>Separate address format, mail routing and mailbox findings, with clear limits for every check.</span></div>
    <ApplicationNavigation finder={featureAvailable(config, "EMAIL_FINDER")} verifier domainSearch={featureAvailable(config, "DOMAIN_SEARCH")} active="verifier" />
    <EmailVerifier persistenceEnabled={config.discovery.persistence} retentionHours={config.discovery.retentionHours} reacherEnabled={config.verification.reacher.enabled} smtpEnabled={config.verification.smtpEnabled} />
  </main><SiteFooter githubUrl={config.githubUrl} /></>;
}
export default function Page() { return <Suspense fallback={<main id="main" className="page-container p-6">Loading email verifier…</main>}><Verifier /></Suspense>; }
