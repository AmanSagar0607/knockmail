import Link from "next/link";

export function ApplicationNavigation({ finder, verifier, domainSearch = false, active }: { finder: boolean; verifier: boolean; domainSearch?: boolean; active: "finder" | "verifier" | "domain" }) {
  return <nav aria-label="Email tools" className="application-navigation">
    {finder && <Link href="/email-finder" aria-current={active === "finder" ? "page" : undefined}>Email finder</Link>}
    {verifier && <Link href="/email-verifier" aria-current={active === "verifier" ? "page" : undefined}>Email verifier</Link>}
    {domainSearch && <Link href="/domain-search" aria-current={active === "domain" ? "page" : undefined}>Domain search</Link>}
  </nav>;
}
