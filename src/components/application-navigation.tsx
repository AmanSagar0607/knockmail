import { MailStack } from "./mail-stack";
import Link from "next/link";

export function ApplicationNavigation({ finder, verifier, domainSearch = false, active }: { finder: boolean; verifier: boolean; domainSearch?: boolean; active: "finder" | "verifier" | "domain" }) {
  return <nav aria-label="Email tools" className="application-navigation">
    {finder && <Link href="/email-finder" aria-current={active === "finder" ? "page" : undefined}><MailStack number="01" title="Hello!" /><span>Email finder</span></Link>}
    {verifier && <Link href="/email-verifier" aria-current={active === "verifier" ? "page" : undefined}><MailStack number="02" title="Checked." /><span>Email verifier</span></Link>}
    {domainSearch && <Link href="/domain-search" aria-current={active === "domain" ? "page" : undefined}><MailStack number="03" title="@" /><span>Domain search</span></Link>}
  </nav>;
}
