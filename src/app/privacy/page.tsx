import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeftIcon } from "lucide-react";
import { getConfig } from "@/server/config";
import { PRIVACY_VERSION } from "@/server/waitlist/schema";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const metadata = {
  title: "Privacy notice · KnockMail",
  description: "How KnockMail handles waitlist information, optional saved discovery data and removal requests.",
};

const sections = [
  {
    id: "indexed-professional-search",
    title: "Optional indexed people and company search",
    text: "When the operator enables indexed search, authenticated searches run against a separate local professional-data index. Search terms are not sent to Wikidata or saved as search history. The operator can ingest selected Wikidata items: public names, occupations, reported employers and company website domains, with source URLs, collection times and field provenance. This shared index does not extract personal email addresses, telephone numbers, birth dates or residence. Employer statements do not establish current employment. Records expire from search after 30 days without refresh and are removed on the next index-store access. Terminal ingestion-job metadata is removed after seven days on access. Suppression identifiers remain to prevent removed entities from being reindexed. Operator backups may retain older copies until expiry. Contact the operator with the source item URL for correction or removal; the operator can immediately suppress the indexed entity. This backend has limited operator-ingested coverage and is distinct from optional saved email-finder results.",
  },
  {
    id: "saved-discovery",
    title: "Optional saved results and background searches",
    text: "Saving is disabled by default and requires both operator enablement and your explicit choice. If you choose to keep results, the application stores the returned contacts, source URLs, excerpts and observation times under your account. If you choose a background search, its name, company domain, provider choices, progress and results are retained until expiry. The default retention is 24 hours; the operator may configure 1 to 168 hours, shown before you choose. You can review or delete your saved data at /discovery-history, including when new discovery is paused. Expiry is enforced on access and records are removed by subsequent requests or the active worker. Data in operator backups may remain until those backups expire. No search history or contact-result cache is created for ordinary unsaved requests. Cached robots policies and public navigation URLs are separate and short lived.",
  },
  {
    id: "reacher",
    title: "Optional Reacher mailbox reports",
    text: "If the operator configures Reacher and you select a mailbox check, your address is sent to that backend. The backend may contact mail servers and retain information under the operator's backend policy. No proxy instructions or email messages are sent by this integration. Backend acceptance, rejection, accept-all and inconclusive reports remain distinct; none confirms identity, ownership or inbox delivery. Reacher is never called automatically by discovery.",
  },
  {
    id: "tinyfish-snippets",
    title: "TinyFish search snippets",
    text: "If you select TinyFish snippets, KnockMail sends the name and confirmed company domain to TinyFish's TinySearch API. A lookup can make up to two complementary searches. TinyFish may retain queries under its own policies. The search can include company websites, public LinkedIn profiles or posts, and other public sites. Only explicitly published work addresses on the confirmed email domain can qualify. KnockMail does not log in to these sites or fetch private profiles; third-party evidence does not confirm employment. Search snippets can be stale and do not confirm identity, employment or mailbox ownership. KnockMail stores shared hourly and daily request counters without names, addresses or result content. The optional source requires an operator-configured API key and is subject to TinyFish's plan allowances.",
  },
  {
    id: "google-snippets",
    title: "Google search snippets",
    text: "If you select Google snippets, KnockMail sends the name and confirmed domain to HasData for a Google search. These providers may retain queries under their own policies. The finder reads public result snippets and links. A snippet may be outdated and does not confirm identity or mailbox ownership. KnockMail stores a shared request count for 24 hours without names or addresses.",
  },
  {
    id: "company-search",
    title: "Company search",
    text: "When you choose Find domains, KnockMail sends the company name to Wikidata and requests public records for matching items. Wikimedia may log these requests. KnockMail does not send your finder’s full-name field or your account information to Wikidata. Choosing a domain fills the finder form. A separate search is required to check the website.",
  },
  {
    id: "domain-search",
    title: "Domain search",
    text: "When domain search is enabled, the company domain you enter is used to check up to eight public pages on that website. The search returns a bounded set of published addresses with source links and timestamps. Company websites receive requests from the operator's server. Fetched pages and raw contact queries are not logged. Returned addresses are not retained unless you explicitly choose to keep results. Results remain in browser memory until you leave or start another search. Keyed hashes of domains, account identifiers and optionally trusted IPs are used in expiring abuse-prevention counters. Domain search does not send messages or probe mailboxes. Individual verification checks require a separate action and follow the verification policy.",
  },
  {
    id: "email-verification",
    title: "Email verification",
    text: "When verification is enabled, the address you enter is checked for format, public mail routing, disposable-domain list membership and common role names. DNS requests contain the domain. If you opt in to a mailbox check and the operator enables it, the domain's mail server receives the address and a random comparison address during an SMTP exchange. No email message is sent. Addresses and verification results are not logged or retained unless you explicitly choose to keep the results. Keyed hashes of account identifiers, addresses, target domains and optionally trusted IPs are used in counters that expire within 24 hours and are removed by later requests. Account information is stored separately by the login system.",
  },
  {
    id: "discovery",
    title: "Email discovery",
    text: "If you select Bluesky public profiles, your name is sent to its public API and explicit public bio addresses may be returned with source links. No account login, private data, posts or messages are accessed. When email discovery is enabled, the name and company domain you submit are used to check a small number of public company pages. If you select public developer profiles, GitHub and GitLab receive the name as a search query and may retain it under their own policies. KnockMail compares public profile email domains locally. Those websites receive requests from the operator's server. Search queries and page contents are not logged. Discovery results and background-search inputs are retained only if you explicitly choose the optional saved-data feature. Results stay in your browser until you leave or start another search. Abuse-prevention counters use keyed hashes of account identifiers, searched domains and, when enabled, caller IP addresses. Counters expire within 24 hours and are cleared by later signup or search attempts. The operator can suppress a company domain, a named person at a company, or an address. Matching saved records are removed and future matching searches or results are excluded. Suppression records use keyed hashes and remain until the operator removes the suppression. Contact the operator with a source URL to report outdated information or request suppression.",
  },
  {
    id: "collection",
    title: "What we collect",
    text: "When you join, we record your email address, signup time, the version of this notice and any referral source you provide. We use these details for product availability updates. Joining does not create an account or give us permission to send unrelated marketing.",
  },
  {
    id: "storage",
    title: "Storage and access",
    text: "The operator of this KnockMail site stores signups in a database. Only its administrators can export or remove records. KnockMail does not share your signup with paid data providers or AI services. The hosting provider may process connection logs under its own policy.",
  },
  {
    id: "abuse-prevention",
    title: "Abuse prevention",
    text: "Short-lived counters limit signup attempts. They use keyed hashes of email addresses and, if the operator enables it, IP addresses. Counters expire within 24 hours. Later signup attempts clear expired counters. The application does not log request bodies.",
  },
  {
    id: "removal",
    title: "Retention and removal",
    text: "You can request removal at any time. The operator must remove waitlist records within 90 days after launch unless you separately agree to further updates. Backup copies expire on the operator’s backup schedule. The operator must keep removed addresses off the list when restoring a backup.",
  },
];

async function PrivacyContact() {
  await connection();
  const { privacyContact } = getConfig();
  return privacyContact ? (
    <p>
      For removal or privacy questions, email{" "}
      <a className="waitlist-highlight break-all underline underline-offset-4 hover:decoration-2" href={`mailto:${privacyContact}`}>
        {privacyContact}
      </a>.
    </p>
  ) : (
    <p>This site has no privacy contact listed. Contact the operator before submitting personal information.</p>
  );
}

export default function PrivacyPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="page-container max-w-5xl flex-1 py-8 sm:py-16">
        <header className="border-b pb-7 sm:pb-10">
          <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeftIcon aria-hidden="true" className="size-4" /> Back to KnockMail
          </Link>
          <h1 className="mt-4 text-balance text-4xl font-medium tracking-[-0.05em] sm:text-6xl">
            Waitlist <span className="waitlist-highlight">privacy notice</span>
          </h1>
          <p className="mt-4 text-sm text-muted-foreground">Version {PRIVACY_VERSION}</p>
        </header>
        <div className="grid gap-8 pt-7 sm:pt-10 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-12 lg:gap-20">
          <nav aria-label="On this page" className="self-start md:sticky md:top-8">
            <p className="mb-2 text-sm font-semibold">On this page</p>
            {sections.map(({ id, title }, index) => (
              <a key={id} href={`#${id}`} className="flex min-h-11 items-center gap-3 text-sm text-muted-foreground hover:text-foreground hover:underline hover:underline-offset-4">
                <span aria-hidden="true" className="waitlist-highlight font-mono text-xs">0{index + 1}</span>
                {title}
              </a>
            ))}
          </nav>
          <div className="min-w-0 max-w-prose space-y-8 leading-7">
            {sections.map(({ id, title, text }) => (
              <section key={id} aria-labelledby={id} className="space-y-3">
                <h2 id={id} tabIndex={-1} className="scroll-mt-8 text-2xl font-medium tracking-tight">{title}</h2>
                <p>{text}</p>
                {id === "removal" && (
                  <Suspense fallback={<p role="status">Loading privacy contact…</p>}>
                    <PrivacyContact />
                  </Suspense>
                )}
              </section>
            ))}
            <p className="border-t pt-5 text-sm leading-6 text-muted-foreground">
              Discovery availability depends on this site’s release settings. Joining the waitlist does not perform a search. No messages are sent automatically.
            </p>
          </div>
        </div>
      </main>
      <SiteFooter showCrew />
    </>
  );
}
