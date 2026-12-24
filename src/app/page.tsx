import { Suspense } from "react";
import { Landing } from "@/components/landing";

export default function Home() {
  return <Suspense fallback={<main className="p-6">Loading KnockMail…</main>}><Landing /></Suspense>;
}
