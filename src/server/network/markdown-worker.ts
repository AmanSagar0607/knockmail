import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { join } from "node:path";

type Job = { resolve: (lines: unknown) => void; reject: (error: Error) => void; cleanup: () => void };
type State = { child?: ChildProcessWithoutNullStreams; jobs: Map<number, Job>; next: number; buffer: string; idle?: ReturnType<typeof setTimeout>; starts: number };
const globalWorker = globalThis as typeof globalThis & { knockmailMarkdownWorker?: State };
const state: State = globalWorker.knockmailMarkdownWorker ??= { jobs: new Map(), next: 0, buffer: "", starts: 0 };

export function stopMarkdownWorker() {
  const child = state.child;
  state.child = undefined;
  clearTimeout(state.idle);
  state.buffer = "";
  for (const job of state.jobs.values()) { job.cleanup(); job.reject(new Error("Markdown worker stopped")); }
  state.jobs.clear();
  child?.kill();
}
export function markdownWorkerStats() { return { starts: state.starts, pending: state.jobs.size }; }

function start() {
  if (state.child) return state.child;
  const env: NodeJS.ProcessEnv = { NODE_ENV: process.env.NODE_ENV };
  for (const key of ["PATH", "SystemRoot", "TEMP", "TMP", "HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA"]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  const child = spawn(process.platform === "win32" ? "python" : "python3",
    ["-I", "-B", "-u", join(process.cwd(), "scripts", "crawl4ai_markdown.py"), "--serve"],
    { env, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
  state.child = child;
  state.starts++;
  child.unref();
  for (const pipe of [child.stdin, child.stdout, child.stderr]) (pipe as unknown as { unref?: () => void }).unref?.();
  child.stderr.on("data", () => {}); // Never log page contents or Python diagnostics.
  child.stdin.on("error", () => { if (state.child === child) stopMarkdownWorker(); });
  child.on("error", () => { if (state.child === child) stopMarkdownWorker(); });
  child.on("exit", () => { if (state.child === child) stopMarkdownWorker(); });
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk: string) => {
    if (state.child !== child) return;
    state.buffer += chunk;
    if (Buffer.byteLength(state.buffer) > 1_000_000) { stopMarkdownWorker(); return; }
    let end: number;
    while ((end = state.buffer.indexOf("\n")) >= 0) {
      const line = state.buffer.slice(0, end);
      state.buffer = state.buffer.slice(end + 1);
      try {
        const message = JSON.parse(line);
        const job = state.jobs.get(message.id);
        if (!job) continue;
        state.jobs.delete(message.id);
        job.cleanup();
        if (message.error) job.reject(new Error("Markdown conversion failed")); else job.resolve(message.lines);
      } catch { stopMarkdownWorker(); return; }
    }
    if (!state.jobs.size) {
      state.idle = setTimeout(stopMarkdownWorker, 60000);
      state.idle.unref();
    }
  });
  return child;
}

export async function runMarkdownJob(blocks: unknown[], signal: AbortSignal) {
  signal.throwIfAborted();
  if (state.jobs.size >= 4) throw new Error("Markdown queue busy");
  const data = JSON.stringify({ id: ++state.next, blocks }) + "\n";
  if (Buffer.byteLength(data) > 6_100_000) throw new Error("Markdown input too large");
  const child = start();
  clearTimeout(state.idle);
  const id = state.next;
  return new Promise<unknown>((resolve, reject) => {
    // Cancellation discards this job's result without cancelling another user's job.
    const aborted = () => {
      state.jobs.get(id)?.reject(new Error("Markdown conversion cancelled"));
      signal.removeEventListener("abort", aborted);
    };
    const timer = setTimeout(stopMarkdownWorker, 8000);
    const cleanup = () => { clearTimeout(timer); signal.removeEventListener("abort", aborted); };
    state.jobs.set(id, { resolve, reject, cleanup });
    signal.addEventListener("abort", aborted, { once: true });
    if (signal.aborted) aborted(); else child.stdin.write(data);
  });
}
