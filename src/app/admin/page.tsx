import { AdminConsole } from "@/components/admin-console";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const metadata = { title: "Administration — KnockMail", robots: { index: false, follow: false } };
export default function AdminPage() {
  return <><SiteHeader /><main id="main" className="page-container flex-1 py-12"><AdminConsole /></main><SiteFooter showCrew /></>;
}
