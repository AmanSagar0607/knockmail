"use client";

import dynamic from "next/dynamic";
import { useCrewMotion } from "./crew-motion";

const FuzzyCritterFooter = dynamic(() => import("@/components/ui/fuzzy-critter-footer"), { ssr: false,
  loading: () => <div className="border-t px-6 py-12 text-center text-4xl font-semibold">knockmail.</div>,
});

export function CritterFooter({ githubUrl, waitlistOpen }: { githubUrl?: string; waitlistOpen: boolean }) {
  const { paused } = useCrewMotion();
  return <section aria-label="KnockMail characters" className="mt-6">
    <FuzzyCritterFooter wordmark="knockmail" name="Good things are on the way." tagline="The right introduction can change your next chapter. We’re building a more accessible way to find it."
      columns={[
        { title: "KnockMail", links: [{ label: waitlistOpen ? "Join the waitlist" : "Product preview", href: waitlistOpen ? "/waitlisted#waitlist-heading" : "/" }, { label: "Privacy notice", href: "/privacy" }] },
        ...(githubUrl ? [{ title: "In the open", links: [{ label: "Source code", href: githubUrl }] }] : []),
      ]}
      legal={[]} copyright="KnockMail · Professional email discovery, in development."
      density={0.3} wind={0.5} idleHops={false} paused={paused} dropLabel={paused ? "" : "Meet the crew again"} />
  </section>;
}
