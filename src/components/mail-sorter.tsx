"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { PaperEnvelope } from "./mail-stack";

const order = [0, 2, 1, 2, 0, 1, 0, 2, 1, 2, 0, 1];
const clamp = (n: number) => Math.max(0, Math.min(1, n));
function ease(n: number) {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
}

export function MailSorter({ children, titles }: { children: ReactNode; titles: string[] }) {
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = track.current!;
    const stage = root.querySelector<HTMLElement>(".sort-stage")!;
    const piles = stage.querySelector<HTMLElement>(".home-letters")!;
    const stacks = Array.from(piles.querySelectorAll<HTMLElement>(".mail-stack"));
    const skip = stage.querySelector<HTMLButtonElement>(".sort-skip")!;
    const sheets = Array.from(stage.querySelectorAll<HTMLElement>(".sort-sheet"), element => ({
      element, stamp: element.querySelector<HTMLElement>(".mail-stamp")!,
      mark: element.querySelector<SVGElement>(".mail-postmark")!,
    }));
    const motion = matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 480px)");
    let frame = 0;
    let top = 0;
    let travel = 0;
    let previous = -1;
    let displayed = -1;
    let lastTime = 0;
    let targets: { x: number; y: number; width: number }[] = [];

    function paint(time = performance.now(), immediate = false) {
      frame = 0;
      if (!motion.matches || !travel) return;
      const raw = clamp((top - root.getBoundingClientRect().top) / travel);
      const target = raw > .999 ? 1 : raw < .001 ? 0 : raw;
      const dt = Math.min(48, time - lastTime || 16);
      lastTime = time;
      displayed = immediate || displayed < 0 ? target : displayed + (target - displayed) * (1 - Math.exp(-dt / 85));
      if (Math.abs(target - displayed) < .0004) displayed = target;
      const progress = displayed;
      if (progress !== target) frame = requestAnimationFrame(paint);
      if (progress === previous) return;
      previous = progress;
      const reveal = ease((progress - .90) / .09);
      piles.inert = reveal < 1;
      root.toggleAttribute("data-sorted", reveal === 1);
      stage.style.setProperty("--reveal", String(reveal));
      stage.style.setProperty("--progress", String(progress));
      const startWidth = targets[1].width * 1.1;
      const startY = (targets[0].y + targets[2].y) / 2 + startWidth * .05;
      const clock = progress * (order.length + 2);
      sheets.forEach(({ element, stamp, mark }, i) => {
        const pile = order[i];
        const dest = targets[pile];
        // Overlap flights and pause each lifted envelope briefly for the postmark.
        const t = clamp((clock - i) / 2);
        const lift = ease(t / .28);
        const fly = ease((t - .32) / .68);
        const height = lift * (1 - fly);
        const depth = order.length - 1 - i;
        const width = startWidth + (dest.width - startWidth) * fly;
        const arc = Math.sin(Math.PI * fly);
        const x = (depth * -.007 + Math.sin(i * 4) * .018) * startWidth * (1 - fly)
          + dest.x * fly + (pile === 1 ? .26 : .08 * (pile - 1)) * width * arc;
        const y = (startY - depth * startWidth * .008) * (1 - fly)
          + (dest.y + Math.floor(depth / 3) * width * .016) * fly
          - width * (.19 * height + .13 * arc);
        const roll = (-depth * .72 + Math.sin(i * 7) * 3) * (1 - fly)
          + (pile - 1) * (15 * arc + 3 * fly);
        element.style.width = width + "px";
        element.style.zIndex = String(t === 0 ? depth + 20 : t === 1 ? i : 40 + i);
        element.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%) perspective(${width * 2}px) rotateX(${39 - height * 27}deg) rotateZ(${roll}deg)`;
        const press = ease((t - .16) / .15);
        stamp.style.opacity = String(clamp((t - .16) * 20));
        stamp.style.transform = `translateZ(${(1 - press) * width * .35}px) rotate(${-18 + press * 23}deg) scale(${2 - press})`;
        mark.style.opacity = String(ease((t - .3) / .05));
      });
    }

    function measure() {
      cancelAnimationFrame(frame);
      frame = 0;
      root.toggleAttribute("data-sorting", motion.matches);
      if (!motion.matches) {
        piles.inert = false;
        return;
      }
      const box = stage.getBoundingClientRect();
      top = parseFloat(getComputedStyle(stage).top);
      travel = root.offsetHeight - stage.offsetHeight;
      targets = stacks.map(stack => {
        const rect = stack.getBoundingClientRect();
        return { x: rect.left + rect.width / 2 - box.left - box.width / 2,
          y: rect.top + rect.height * .54 - box.top, width: rect.width * .9 };
      });
      previous = -1;
      paint(performance.now(), true);
    }
    function scroll() {
      if (!frame && motion.matches) frame = requestAnimationFrame(paint);
    }
    function finish() {
      window.scrollBy({ top: root.getBoundingClientRect().top - top + travel + 2, behavior: "instant" });
      paint(performance.now(), true);
      piles.querySelector("button")?.focus({ preventScroll: true });
    }
    const observer = new ResizeObserver(measure);
    const visibility = () => { if (document.hidden) { cancelAnimationFrame(frame); frame = 0; } else scroll(); };
    document.addEventListener("visibilitychange", visibility);
    observer.observe(stage);
    observer.observe(root);
    motion.addEventListener("change", measure);
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("resize", measure);
    skip.addEventListener("click", finish);
    measure();
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("resize", measure);
      motion.removeEventListener("change", measure);
      skip.removeEventListener("click", finish);
      root.removeAttribute("data-sorting");
      piles.inert = false;
    };
  }, []);

  return <div className="sort-track" ref={track}>
    <div className="sort-stage">
      <span className="sort-hint" aria-hidden="true">Scroll to sort ↓</span>
      {children}
      <div className="sort-flight" aria-hidden="true">
        {order.map((pile, i) => <span key={i} className="sort-sheet">
          <PaperEnvelope number={"0" + (pile + 1)} title={titles[pile]} />
        </span>)}
      </div>
      <button type="button" className="sort-skip">Skip sorting ↓</button>
    </div>
  </div>;
}
