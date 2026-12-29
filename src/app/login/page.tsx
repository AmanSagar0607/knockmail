import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPage } from "@/components/auth-page";

export const metadata: Metadata = { title: "Log in · KnockMail", robots: { index: false, follow: false } };
export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <Suspense fallback={<main id="main" className="page-container p-6">Loading…</main>}><AuthPage mode="login" searchParams={searchParams} /></Suspense>;
}
