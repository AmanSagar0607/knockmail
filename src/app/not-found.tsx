import Link from "next/link";
import { ArrowLeftIcon } from "lucide-react";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { buttonVariants } from "@/components/ui/button";

export const metadata = { title: "Page not found · KnockMail" };

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="page-container flex flex-1 flex-col items-center justify-center py-14 text-center">
        <p className="waitlist-highlight font-mono text-sm font-medium tracking-widest">404</p>
        <h1 className="mt-4 text-balance text-5xl font-medium tracking-[-0.055em] sm:text-7xl">
          Page not found
        </h1>
        <p className="mt-5 max-w-sm text-balance leading-7 text-muted-foreground">
          Check the address or head back to KnockMail.
        </p>
        <div className="mt-8 flex flex-col items-center gap-2 sm:flex-row sm:gap-6">
          <Link href="/" className={buttonVariants({
            size: "lg",
            className: "min-h-11 bg-[var(--waitlist-action)] px-5 text-[var(--waitlist-action-foreground)] hover:bg-[var(--waitlist-action)] hover:brightness-95",
          })}>
            <ArrowLeftIcon aria-hidden="true" /> Back to KnockMail
          </Link>
          <Link href="/privacy" className="inline-flex min-h-11 items-center text-sm underline underline-offset-4 hover:decoration-2">
            Waitlist privacy notice
          </Link>
        </div>
      </main>
      <SiteFooter showCrew />
    </>
  );
}
