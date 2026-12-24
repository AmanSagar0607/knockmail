import { Suspense } from "react";
import { Landing } from "@/components/landing";

export default function WaitlistedPage() {
  return <Suspense fallback={<main className="p-6">Loading waitlist…</main>}><Landing page="waitlisted" /></Suspense>;
}
