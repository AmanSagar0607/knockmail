import Link from "next/link";
import { SiteBrand } from "./site-brand";

export function SiteFooter({ githubUrl = "https://github.com/AmanSagar0607/knockmail" }: { githubUrl?: string; showCrew?: boolean }) {
  return <footer className="site-footer page-container"><div className="site-footer-intro"><SiteBrand compact /><p>Open-source email discovery.<br />Public evidence, with context.</p><span>© 2026 KnockMail</span></div><nav aria-label="Footer navigation"><div><h2>Explore</h2><Link href="/">Home</Link><Link href="/#home-how">How it works</Link><Link href="/brand">Brand studio</Link></div><div><h2>Project</h2><a href={githubUrl}>GitHub repository</a><a href={`${githubUrl}/blob/main/README.md`}>Setup guide</a><a href={`${githubUrl}/blob/main/LICENSE`}>MIT licence</a></div><div><h2>Your data</h2><Link href="/privacy">Privacy notice</Link><Link href="/discovery-history">Saved data</Link><Link href="/account">Your account</Link></div></nav><p className="site-footer-note">Publicly listed addresses are not proof of identity or delivery. KnockMail does not send outreach.</p></footer>;
}
