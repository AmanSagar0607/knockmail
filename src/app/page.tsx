import type { Metadata } from "next";
﻿import { Suspense } from "react";
import { Landing } from "@/components/landing";

export const metadata: Metadata = { title: "KnockMail · Find your next introduction", description: "Discover published professional email addresses, review their public sources and make your next introduction." };

export default function Home() {
  return <Suspense fallback={<main className="p-6">Loading KnockMail…</main>}><Landing /></Suspense>;
}
