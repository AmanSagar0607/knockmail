"use client";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";

export function AuthNavigation() {
  const { data: session, isPending } = authClient.useSession();
  return <Link href={session ? "/account" : "/login"} className="auth-nav-link" aria-busy={isPending}>{session ? "Account" : "Log in"}</Link>;
}
