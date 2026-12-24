"use client";

import dynamic from "next/dynamic";
import { useCrewMotion } from "./crew-motion";
import type { Critter } from "@/components/ui/fuzzy-critter-footer";

const FuzzyScene = dynamic(() => import("@/components/ui/fuzzy-critter-footer"), { ssr: false });
const crew: Critter[] = [
  { shape: "cloud", colors: ["#f0bc14", "#ffdc64"], eyes: "dashes", size: 0.8 },
  { shape: "bean", colors: ["#32b763", "#baf3ca"], eyes: "big", size: 0.75 },
];
export function MailroomCrew() {
  const { paused, wake } = useCrewMotion();
  return <div className="mailroom-unit"><div className="mailroom-companions" data-paused={paused} role="button" tabIndex={0} aria-label="Animate mail agents" onPointerEnter={wake} onPointerDown={wake} onPointerMove={wake} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); wake(); } }}>
    <FuzzyScene className="mail-crew-scene" wordmark="" name="" tagline="" columns={[]} legal={[]} copyright=""
      critters={crew} density={0.2} wind={0.4} idleHops={!paused} paused={paused} curve={false} dropLabel="" />
    <svg className="mailroom-fallback" viewBox="0 0 160 100" fill="none">
      <path d="M12 80Q2 62 14 46Q10 30 29 31Q41 16 49 32Q69 29 66 49Q79 65 64 81Z" fill="var(--crew-yellow)" />
      <path d="M92 81Q77 66 91 46Q92 24 113 31Q134 20 143 43Q153 57 141 82Z" fill="var(--crew-green)" />
      <path d="M28 51h7m10 0h7m53 0h4m13 0h4" stroke="var(--crew-ink)" strokeWidth="4" strokeLinecap="round" />
      <path d="M35 65q7 7 14 0m60 0q5 5 10 0" stroke="var(--crew-ink)" strokeWidth="2" strokeLinecap="round" />
    </svg>
    <svg className="mailroom-envelope mailroom-envelope-one" viewBox="0 0 40 30" fill="none"><rect x="2" y="3" width="36" height="25" rx="4" fill="var(--background)" stroke="var(--foreground)" strokeWidth="1.5" /><path d="m3 5 17 12L37 5" stroke="var(--foreground)" strokeWidth="1.5" /><path d="M28 22h6" stroke="var(--crew-green)" strokeWidth="2" /></svg>
    <svg className="mailroom-envelope mailroom-envelope-two" viewBox="0 0 40 30" fill="none"><rect x="2" y="3" width="36" height="25" rx="4" fill="var(--background)" stroke="var(--foreground)" strokeWidth="1.5" /><path d="m3 5 17 12L37 5" stroke="var(--foreground)" strokeWidth="1.5" /><circle cx="31" cy="22" r="3" fill="var(--crew-yellow)" /></svg>
  </div></div>;
}
