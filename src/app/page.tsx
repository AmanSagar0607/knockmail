import type { Metadata } from "next";
﻿import { Suspense } from "react";
import { Landing } from "@/components/landing";

export const metadata: Metadata = { title: "KnockMail · Go straight to the recruiter", description: "Find published work emails for your next opportunity and review the public sources. Direct access for AI agents is coming." };

export default function Home() {
  return <Suspense fallback={<main className="p-6">Loading KnockMail…</main>}><Landing /></Suspense>;
}
