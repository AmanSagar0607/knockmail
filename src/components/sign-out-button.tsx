"use client";
import { useSignOut } from "@/hooks/use-sign-out";
import { Button } from "./ui/button";

export function SignOutButton() {
  const { signOut, busy, error } = useSignOut();
  return <div><Button variant="outline" className="min-h-11" disabled={busy} onClick={signOut}>{busy ? "Signing out…" : "Sign out"}</Button><p role="alert" className="mt-2 text-sm text-destructive">{error}</p></div>;
}
