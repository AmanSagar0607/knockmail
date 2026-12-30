"use client";
import { useId } from "react";
import Link from "next/link";

export function RetentionOption({ enabled, checked, onChange, hours }: { enabled: boolean; checked: boolean; onChange: (value: boolean) => void; hours: number }) {
  const id = useId();
  if (!enabled) return null;
  return <div className="grid gap-1">
    <label className="finder-help flex min-h-11 items-center gap-2"><input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} aria-describedby={id} />Keep these results for {hours} hours</label>
    <p id={id} className="finder-help">Saves contact details and evidence to your account until expiry. <Link href="/discovery-history" className="underline underline-offset-4">Review or delete saved data</Link> at any time.</p>
  </div>;
}
