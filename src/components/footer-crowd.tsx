"use client";

import { useEffect, useRef, useState } from "react";
import { Mail, Pause, Play } from "lucide-react";
import "./footer-crowd.css";

// Adapted from the supplied Floo Design Cold Email Crowd Hero.
export function FooterCrowd() {
  const root = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const scene = root.current;
    if (!scene) return;
    const observer = new IntersectionObserver(([entry]) => {
      scene.toggleAttribute("data-visible", entry.isIntersecting);
    });
    observer.observe(scene);
    return () => observer.disconnect();
  }, []);
  return <div ref={root} className="footer-crowd" data-paused={paused}>
    <button type="button" aria-label={paused ? "Play crowd animation" : "Pause crowd animation"}
      onClick={() => setPaused(value => !value)}>
      {paused ? <Play size={16} /> : <Pause size={16} />}
    </button>
    {[0, 1].map(row => <div className="crowd-lane" key={row} aria-hidden="true">
      {[0, 1].map(copy => <div key={copy} className="crowd-group">
        {Array.from({length: 10}, (_, i) => <span key={i} className="crowd-walker"
          style={{ animationDelay: "-" + i * .31 + "s", bottom: (i * 17 % 23) + "px" }}>
          <span className="crowd-person" style={{backgroundImage: "url(/crowd/person-" + (row * 10 + i) + ".svg)"}} />
          {row === 1 && i % 4 === 1 && <span className="crowd-post"><Mail size={18} /></span>}
        </span>)}
      </div>)}
    </div>)}
  </div>;
}
