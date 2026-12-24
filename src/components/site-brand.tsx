import Image from "next/image";
import Link from "next/link";

export function SiteBrand({ compact = false }: { compact?: boolean }) {
  return <Link href="/" className={`site-brand${compact ? " site-brand-compact" : ""}`} aria-label="KnockMail home">
    <Image src="/brand/knockmail-mailbox.png" alt="" width={40} height={40} className="site-brand-mailbox" />
    <span className="site-brand-name">knockmail<span aria-hidden="true">.</span></span>
  </Link>;
}
