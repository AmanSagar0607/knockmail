import Image from "next/image";
import Link from "next/link";
import { brand } from "@/lib/brand";

export function SiteBrand({ compact = false }: { compact?: boolean }) {
  return <Link href="/" className={`site-brand${compact ? " site-brand-compact" : ""}`} aria-label="KnockMail home">
    <Image src={brand.wordmark} alt="" width={405} height={64} className="brand-lockup" priority />
  </Link>;
}
