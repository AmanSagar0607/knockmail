"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";

const MotionContext = createContext({ paused: false, reduced: false, wake: () => {} });
function subscribe(onChange: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
export function CrewMotionProvider({ children }: { children: React.ReactNode }) {
  const [active, setActive] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const reduced = useSyncExternalStore(subscribe, () => window.matchMedia("(prefers-reduced-motion: reduce)").matches, () => true);
  const wake = useCallback(() => {
    if (reduced) return;
    setActive(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setActive(false), 4000);
  }, [reduced]);
  useEffect(() => {
    timer.current = setTimeout(() => setActive(false), 4000);
    return () => clearTimeout(timer.current);
  }, []);
  return <MotionContext.Provider value={{ paused: !active || reduced, reduced, wake }}>{children}</MotionContext.Provider>;
}
export const useCrewMotion = () => useContext(MotionContext);
