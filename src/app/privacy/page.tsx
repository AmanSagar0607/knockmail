import { Suspense } from "react";
import { connection } from "next/server";
import { getConfig } from "@/server/config";
import { PRIVACY_VERSION } from "@/server/waitlist/schema";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

async function PrivacyNotice() {
  await connection();
  const { privacyContact } = getConfig();
  return <><SiteHeader /><main id="main" className="mx-auto w-full max-w-3xl flex-1 space-y-7 px-4 py-16 sm:px-6">
    <h1 className="text-3xl font-semibold">Waitlist privacy notice</h1>
    <p className="text-sm text-muted-foreground">Version {PRIVACY_VERSION}</p>
    <p className="leading-7">This KnockMail instance collects your email address, signup time, privacy-notice version and optional referral source to send product availability updates. Joining does not create a product account or authorize unrelated marketing.</p>
    <section className="space-y-3"><h2 className="text-xl font-semibold">Storage and access</h2><p className="leading-7">Signups are stored in a database operated by this instance owner. Only its administrators may export or remove records. No paid data provider or AI service receives your signup from this application. Your hosting operator may process connection logs under its own policy.</p></section>
    <section className="space-y-3"><h2 className="text-xl font-semibold">Abuse prevention</h2><p className="leading-7">Short-lived counters limit submissions. Email addresses and, when configured by the operator, IP addresses are represented in those counters by keyed hashes. Counters expire within 24 hours and are cleaned on subsequent signup attempts. Request bodies are not written to application logs.</p></section>
    <section className="space-y-3"><h2 className="text-xl font-semibold">Retention and removal</h2><p className="leading-7">The operator must remove waitlist records within 90 days after launch unless you separately agree to further updates. Earlier removal is available on request. Backup copies expire under the operator’s backup schedule; removed addresses must not be reintroduced from a restored backup.</p>
      {privacyContact ? <p className="leading-7">For removal or privacy questions, email <a className="break-all underline underline-offset-4" href={`mailto:${privacyContact}`}>{privacyContact}</a>.</p> : <p className="leading-7">This instance has not configured its privacy contact. Contact the person operating it before submitting personal information.</p>}
    </section>
    <p className="text-sm leading-6 text-muted-foreground">The finder has not launched. This waitlist does not search for anyone’s contact information or send messages automatically.</p>
  </main><SiteFooter showCrew /></>;
}
export default function PrivacyPage() {
  return <Suspense fallback={<main className="p-6">Loading privacy notice…</main>}><PrivacyNotice /></Suspense>;
}
