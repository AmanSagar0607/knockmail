"use client";

import Link from "next/link";
import { ChevronDownIcon, LogOutIcon, UserRoundIcon } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { useSignOut } from "@/hooks/use-sign-out";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export function AuthNavigation() {
  const { data: session, isPending } = authClient.useSession();
  const { signOut, busy, error } = useSignOut();
  if (isPending) return <Button variant="ghost" disabled className="min-h-11 text-xs" aria-label="Loading account">Account…</Button>;
  if (!session) return <Link href="/login" className="auth-nav-link">Log in</Link>;
  const initials = session.user.name.trim().split(/\s+/u).filter(Boolean).slice(0, 2).map(part => Array.from(part)[0]).join("").toLocaleUpperCase() || "U";
  return <DropdownMenu>
    <DropdownMenuTrigger render={<Button variant="ghost" />} className="min-h-11 gap-2 px-2" aria-label="Account menu" aria-busy={busy}>
      <Avatar size="sm" aria-hidden="true"><AvatarFallback>{initials}</AvatarFallback></Avatar>
      <span className="text-xs">Account</span><ChevronDownIcon className="size-3" aria-hidden="true" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" sideOffset={8} className="w-64 max-w-[calc(100vw-32px)] border border-border p-1.5">
      <DropdownMenuGroup>
        <DropdownMenuLabel className="px-3 py-3">
          <span className="block break-words text-sm font-medium text-foreground">{session.user.name}</span>
          <span className="mt-1 block break-all text-xs font-normal leading-5 text-muted-foreground">{session.user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href="/account" />} className="min-h-11 gap-3 px-3 cursor-pointer"><UserRoundIcon aria-hidden="true" />My account</DropdownMenuItem>
        <DropdownMenuItem disabled={busy} closeOnClick={false} onClick={signOut} className="min-h-11 gap-3 px-3 cursor-pointer"><LogOutIcon aria-hidden="true" />{busy ? "Signing out…" : "Sign out"}</DropdownMenuItem>
      </DropdownMenuGroup>
      <p role="status" aria-live="polite" className="sr-only">{busy ? "Signing out…" : ""}</p>
      {error && <p role="alert" className="px-3 pb-2 text-xs leading-5 text-destructive">{error}</p>}
    </DropdownMenuContent>
  </DropdownMenu>;
}
