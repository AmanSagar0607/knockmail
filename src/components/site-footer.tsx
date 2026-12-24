import Link from "next/link";
import { DiscoveryIllustration } from "./discovery-illustration";
import { SiteBrand } from "./site-brand";

export function SiteFooter({ githubUrl = "https://github.com/AmanSagar0607/knockmail", showCrew = false }: { githubUrl?: string; showCrew?: boolean }) {
  return <>{showCrew && <div className="page-container pb-5"><DiscoveryIllustration /></div>}<footer className="site-footer page-container">
    <div className="site-footer-brand"><SiteBrand compact /><span>© 2026</span></div>
    <nav aria-label="Footer navigation"><a href={githubUrl}>GitHub</a><Link href="/privacy">Privacy</Link></nav>
  </footer></>;
}
