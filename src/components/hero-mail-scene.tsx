"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { useCrewMotion } from "./crew-motion";
import type { Critter } from "./ui/fuzzy-critter-footer";

const FuzzyScene = dynamic(() => import("./ui/fuzzy-critter-footer"), { ssr: false });
const sender: Critter[] = [{ shape: "cloud", colors: ["#f0bc14", "#ffdc64"], eyes: "dashes", size: 1.35 }];
const receiver: Critter[] = [{ shape: "bean", colors: ["#32b763", "#baf3ca"], eyes: "big", size: 1.35 }];
type StoryPhase = "idle" | "searching" | "sending" | "receiving" | "success" | "settled";
const storyboard: [number, StoryPhase][] = [[180, "searching"], [950, "sending"], [2350, "receiving"], [2850, "success"], [3650, "settled"]];

function CritterFallback({ recipient = false }: { recipient?: boolean }) {
  return <svg className="hero-critter-fallback" viewBox="0 0 128 119" aria-hidden="true">
    <ellipse cx="64" cy="108" rx="35" ry="5" fill="currentColor" opacity=".08" />
    {recipient
      ? <path d="M40 27C59 13 91 24 99 48C110 79 88 105 64 105C37 105 24 88 27 68C29 51 24 40 40 27Z" fill={receiver[0].colors[0]} />
      : <path d="M28 42C22 24 48 13 61 29C77 13 101 28 97 44C118 54 109 80 94 83C94 106 66 112 56 98C37 110 17 93 23 76C6 65 12 46 28 42Z" fill={sender[0].colors[0]} />}
    <path d={recipient ? "M52 55v12m24-12v12" : "M46 61h11m15 0h11"} stroke="white" strokeWidth={recipient ? 9 : 6} strokeLinecap="round" />
  </svg>;
}

export function HeroMailScene() {
  const { paused, reduced, wake } = useCrewMotion();
  const lettersRef = useRef<SVGSVGElement>(null);
  const [phase, setPhase] = useState<StoryPhase>("idle");
  const [cycle, setCycle] = useState(0);
  const visiblePhase: StoryPhase = paused || reduced ? "settled" : phase;
  useEffect(() => {
    if (reduced) return;
    const timers = storyboard.map(([delay, next]) => setTimeout(() => setPhase(next), delay));
    return () => timers.forEach(clearTimeout);
  }, [cycle, reduced]);
  useEffect(() => {
    const letters = lettersRef.current;
    if (!letters) return;
    if (visiblePhase === "sending" && !paused && !reduced) {
      letters.setCurrentTime(0);
      letters.unpauseAnimations();
    } else letters.pauseAnimations();
  }, [visiblePhase, cycle, paused, reduced]);
  const replay = () => {
    if (reduced) return;
    wake();
    setPhase("idle");
    setCycle(value => value + 1);
  };
  const keyboardWake = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); replay(); }
  };
  const enter = () => { if (visiblePhase === "settled") replay(); };
  const received = visiblePhase === "receiving" || visiblePhase === "success" || visiblePhase === "settled";
  return <div className="hero-mail-scene" data-paused={paused} data-phase={visiblePhase} data-cycle={cycle} role="group" aria-label="Illustrative mailroom story: KnockMail searches, sends a connection, and the recipient receives it. Not a live email search.">
    <div className="hero-mail-actors">
      <div className="hero-mail-actor hero-mail-sender" role="button" tabIndex={reduced ? -1 : 0} aria-disabled={reduced} aria-label="Animate sender mail agent" onPointerEnter={enter} onClick={replay} onKeyDown={keyboardWake}><CritterFallback /><FuzzyScene className="hero-critter" wordmark="" name="" tagline="" columns={[]} legal={[]} copyright="" critters={sender} density={0.2} wind={0.4} idleHops={false} paused={paused} curve={false} dropLabel="" /></div>
      <div className="hero-mail-actor hero-mail-receiver" role="button" tabIndex={reduced ? -1 : 0} aria-disabled={reduced} aria-label="Animate receiver mail agent" onPointerEnter={enter} onClick={replay} onKeyDown={keyboardWake}><CritterFallback recipient /><FuzzyScene className="hero-critter" wordmark="" name="" tagline="" columns={[]} legal={[]} copyright="" critters={receiver} density={0.2} wind={0.4} idleHops={false} paused={paused} curve={false} dropLabel="" /></div>
      <svg ref={lettersRef} className="hero-mail-flight" viewBox="0 0 720 230" fill="none" preserveAspectRatio="none" aria-hidden="true">
        {visiblePhase === "searching" && <g className="hero-search-signal"><circle cx="100" cy="168" r="21" stroke="var(--waitlist-highlight)" strokeWidth="1.4" /><circle cx="100" cy="168" r="32" stroke="var(--waitlist-highlight)" strokeWidth="1" opacity="0.4" /></g>}
        <g key={`${cycle}-${visiblePhase === "sending" ? "flight" : "rest"}`} className="hero-story-envelope" transform={visiblePhase === "sending" ? undefined : `translate(${received ? "615 164" : "105 168"})`} opacity={visiblePhase === "idle" ? 0.15 : 1}>
          <rect x="-15" y="-10" width="30" height="22" rx="4" fill="var(--background)" stroke="var(--foreground)" strokeWidth="1.3" /><path d="m-14-8 14 10 14-10" stroke="var(--foreground)" strokeWidth="1.3" />
          <image href="/brand/knockmail-mailbox.png" x="5" y="3" width="7" height="7" />
          {visiblePhase === "sending" && <animateMotion dur="1.4s" repeatCount="1" fill="freeze" rotate="auto" path="M105 168 C250 230 480 215 615 164" />}
        </g>
        {received && <g className={visiblePhase === "receiving" || visiblePhase === "success" ? "hero-connection-check hero-connection-check-arriving" : "hero-connection-check"} transform="translate(640 148)"><circle r="10" fill="var(--waitlist-action)" /><path d="m-4 0 3 3 5-6" stroke="var(--waitlist-action-foreground)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></g>}
      </svg>
    </div>
  </div>;
}
