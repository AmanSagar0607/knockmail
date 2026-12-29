"use client";

import { useEffect, useRef, useState } from "react";
import { Mail, Pause, Play, Send } from "lucide-react";
import "./footer-crowd.css";

// Adapted from the supplied Floo Design Cold Email Crowd Hero.
export function FooterCrowd() {
  const root = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const scene = root.current;
    if (!scene) return;
    const lane = scene.querySelectorAll<HTMLElement>(".crowd-lane")[1];
    const walkers = Array.from(lane.querySelectorAll<HTMLElement>(".crowd-walker"));
    const path = scene.querySelector<SVGPathElement>(".crowd-route path")!;
    const mail = scene.querySelector<HTMLElement>(".crowd-flight")!;
    const bubble = scene.querySelector<HTMLElement>(".crowd-reply")!;
    const replay = scene.querySelector<HTMLButtonElement>(".crowd-send")!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const lines = [["Coffee soon?", "Friday works!"], ["Got a minute?", "Of course!"], ["Hello there!", "Hey, hi!"]];
    let visible = false, frame = 0, previous = 0, elapsed = 0, round = -1;
    let sender: HTMLElement | undefined, recipient: HTMLElement | undefined;
    const point = (person: HTMLElement, area: DOMRect) => {
      const rect = person.getBoundingClientRect();
      return { x: rect.left + rect.width / 2 - area.left, y: rect.top - area.top - 12 };
    };
    function clear() {
      sender?.removeAttribute("data-talking");
      recipient?.removeAttribute("data-talking");
      sender = recipient = undefined;
      bubble.style.opacity = mail.style.opacity = path.style.opacity = "0";
    }
    function start(selected?: HTMLElement) {
      clear();
      const area = scene!.getBoundingClientRect();
      const people = walkers.filter(person => {
        const { x } = point(person, area);
        return x > Math.min(110, area.width * .25) && x < area.width - 24;
      });
      if (people.length < 2) return;
      round = (round + 1) % lines.length;
      sender = selected ?? people[round % 2 ? people.length - 1 : Math.floor(people.length * .28)];
      const origin = point(sender, area).x;
      recipient = people.filter(person => person !== sender).sort((a,b) =>
        Math.abs(point(b, area).x - origin) - Math.abs(point(a, area).x - origin))[0];
      sender.dataset.talking = recipient.dataset.talking = "true";
      elapsed = 0;
    }
    function tick(time: number) {
      elapsed += Math.min(50, time - previous);
      previous = time;
      if (!sender || !recipient || elapsed >= 5100) start();
      if (sender && recipient) {
        const area = scene!.getBoundingClientRect();
        const a = point(sender, area), b = point(recipient, area);
        const reply = elapsed >= 2000;
        const t = reply ? elapsed - 2000 : elapsed;
        const from = reply ? b : a, to = reply ? a : b;
        const u = Math.max(0, Math.min(1, (t - 970) / 910));
        const v = u * u * (3 - 2 * u);
        const peak = 30;
        const x = from.x + (to.x - from.x) * v;
        const y = (1-v)**2 * from.y + 2*v*(1-v)*peak + v*v*to.y;
        path.setAttribute("d", `M${from.x} ${from.y} Q${(from.x+to.x)/2} ${peak} ${to.x} ${to.y}`);
        path.style.opacity = String(Math.sin(Math.PI*u)*.85);
        mail.style.opacity = String(Math.min(1,u*9,(1-u)*9));
        mail.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${(v-.5)*45*Math.sign(to.x-from.x)}deg)`;
        const pop = Math.max(0, Math.min(1,t/190,(1120-t)/180));
        const label = lines[round][Number(reply)];
        if (bubble.textContent !== label) bubble.textContent = label;
        bubble.style.opacity = String(pop);
        bubble.style.transform = `translate(${Math.max(68,Math.min(area.width-68,from.x))}px,${from.y}px) translate(-50%,-100%) scale(${.75+.25*pop})`;
        if (elapsed > 3950) {
          sender.removeAttribute("data-talking");
          recipient.removeAttribute("data-talking");
        }
      }
      frame = requestAnimationFrame(tick);
    }
    const sync = () => {
      cancelAnimationFrame(frame);
      if (reduced.matches) clear();
      if (visible && scene.dataset.paused !== "true" && !reduced.matches && !document.hidden) {
        previous = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };
    const interact = (event: Event) => {
      if (scene.dataset.paused === "true" || reduced.matches) return;
      const person = event.target instanceof Element ? event.target.closest<HTMLElement>(".crowd-walker") : null;
      if (person || event.currentTarget === replay) start(person ?? undefined);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      scene.toggleAttribute("data-visible", visible);
      sync();
    });
    const pauseChanges = new MutationObserver(sync);
    pauseChanges.observe(scene, { attributes: true, attributeFilter: ["data-paused"] });
    observer.observe(scene);
    lane.addEventListener("click", interact);
    replay.addEventListener("click", interact);
    reduced.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      pauseChanges.disconnect();
      observer.disconnect();
      cancelAnimationFrame(frame);
      reduced.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      lane.removeEventListener("click", interact);
      replay.removeEventListener("click", interact);
      sender?.removeAttribute("data-talking");
      recipient?.removeAttribute("data-talking");
    };
  }, []);
  return <div ref={root} className="footer-crowd" data-paused={paused}>
    <button type="button" aria-label={paused ? "Play crowd animation" : "Pause crowd animation"}
      onClick={() => setPaused(value => !value)}>
      {paused ? <Play size={16} /> : <Pause size={16} />}
    </button>
    <button className="crowd-send" type="button" disabled={paused} aria-label="Play a sample email exchange" title="Play a sample email exchange"><Send size={16} /></button>
    {[0, 1].map(row => <div className="crowd-lane" key={row} aria-hidden="true">
      {[0, 1].map(copy => <div key={copy} className="crowd-group">
        {Array.from({length: 10}, (_, i) => <span key={i} className="crowd-walker"
          style={{ animationDelay: "-" + i * .31 + "s", bottom: (i * 17 % 23) + "px" }}>
          <span className="crowd-person" style={{backgroundImage: "url(/crowd/person-" + (row * 10 + i) + ".svg)"}} />

        </span>)}
      </div>)}
    </div>)}
    <svg className="crowd-route" aria-hidden="true"><path fill="none" stroke="#dda900" strokeWidth="2" strokeDasharray="4 6" /></svg>
    <span className="crowd-flight" aria-hidden="true"><Mail size={23} /></span>
    <span className="crowd-reply" aria-hidden="true" />
  </div>;
}
