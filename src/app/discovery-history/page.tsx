import { Suspense } from "react";
import { requireSession } from "@/server/session";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { DiscoveryHistory } from "@/components/discovery-history";

export const metadata = { title: "Saved discovery data · KnockMail", robots: { index: false, follow: false } };
async function SavedData() {
  await requireSession("/discovery-history");
  return <><SiteHeader /><main id="main" className="page-container min-w-0 flex-1 py-10"><div className="mx-auto min-w-0 max-w-4xl"><h1 className="mb-6 text-3xl font-medium tracking-tight">Your saved discovery data</h1><DiscoveryHistory /></div></main><SiteFooter /></>;
}
export default function Page() { return <Suspense fallback={<main id="main" className="page-container p-6">Loading saved data…</main>}><SavedData /></Suspense>; }
