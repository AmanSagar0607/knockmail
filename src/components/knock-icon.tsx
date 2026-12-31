import type { SVGProps } from "react";
import { knockIcons, type KnockIconName } from "@/lib/knock-icons";
export function KnockIcon({ name, title, ...props }: SVGProps<SVGSVGElement> & { name: KnockIconName; title?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="24" height="24" aria-hidden={title ? undefined : true} role={title ? "img" : undefined} aria-label={title} {...props}>{title && <title>{title}</title>}<path d={knockIcons[name]} /></svg>;
}
