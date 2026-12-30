import type { DiscoveryResponse } from "./discovery";

export type JobProgress = { provider: string; state: string; checked?: number };
export type PartialDiscoveryContact = Pick<DiscoveryResponse["results"][number], "email" | "evidence">;
export async function waitForDiscoveryJob(id: string, parent: AbortSignal, progress: (events: JobProgress[]) => void, partial?: (contacts: PartialDiscoveryContact[]) => void): Promise<DiscoveryResponse> {
  const signal = AbortSignal.any([parent, AbortSignal.timeout(180_000)]);
  while (true) {
    const response = await fetch("/api/discovery-jobs?id=" + encodeURIComponent(id), { signal, cache: "no-store" });
    const body = await response.json();
    if (!response.ok) throw new Error(body.message ?? "The saved search is unavailable.");
    progress(body.progress ?? []);
    partial?.(body.partial ?? []);
    if (body.state === "completed" && body.result) return body.result;
    if (["failed", "cancelled"].includes(body.state)) throw new Error(body.error ?? "The search was canceled.");
    await new Promise<void>((resolve, reject) => {
      const abort = () => { clearTimeout(timer); signal.removeEventListener("abort", abort); reject(new Error("Stopped waiting")); };
      const timer = setTimeout(() => { signal.removeEventListener("abort", abort); resolve(); }, 1000);
      signal.addEventListener("abort", abort, { once: true });
      if (signal.aborted) abort();
    });
  }
}
