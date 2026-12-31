import Image from "next/image";
import type { brandCharacters } from "@/lib/brand";
export function BrandCharacter({ character = "find", state = "idle", className = "", size = 160, eager = false }: {
  character?: typeof brandCharacters[number]["id"];
  state?: "idle" | "working" | "thinking" | "success" | "error" | "sleeping";
  className?: string; size?: number; eager?: boolean;
}) {
  return <Image src={`/brand/characters/${character}${state === "idle" ? "" : `-${state}`}.svg`} loading={eager ? "eager" : "lazy"} alt="" aria-hidden="true" width={size} height={size} className={`brand-character ${className}`} data-state={state} />;
}
