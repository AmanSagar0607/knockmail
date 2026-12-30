"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "./ui/button";
import type { DiscoveryEvidence } from "@/lib/discovery";
import type { DiscoveryResponse } from "@/lib/discovery";
import type { VerificationResult } from "@/lib/verification";

type SavedData = {
  contacts: { id: string; email: string; fullName: string | null; domain: string; expires: number; evidence?: DiscoveryEvidence[] }[];
  jobs: { id: string; state: string; expires: number; query?: { fullName?: string; domain?: string }; progress: { provider: string; state: string }[] }[];
  verifications: { id: string; result: VerificationResult; expires: number }[];
};
export function DiscoveryHistory() {
  const [data, setData] = useState<SavedData>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [selected, setSelected] = useState<DiscoveryResponse>();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const response = await fetch("/api/discovery-data", { signal: controller.signal, cache: "no-store" });
        const body = await response.json();
        if (!response.ok) throw new Error(body.message ?? "Saved data is unavailable.");
        setData(body); setError("");
        if (body.jobs.some((job: { state: string }) => ["queued", "running"].includes(job.state))) timer = setTimeout(load, 2000);
      } catch { if (!controller.signal.aborted) setError("Saved data could not be loaded. Please refresh."); }
    };
    void load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [revision]);
  return <div className="grid min-w-0 gap-8">
    <p className="text-sm leading-6 text-muted-foreground">Only searches you chose to retain appear here. Expired records are unavailable. Deleting saved data does not remove the original public source or an external provider&apos;s records.</p>
    <div className="flex flex-wrap gap-3"><Button variant="outline" disabled={pending} onClick={() => setRevision(value => value + 1)}>Refresh saved data</Button>
      <Button variant="outline" disabled={pending || !data} onClick={async () => {
        setPending(true); setError("");
        try {
          const response = await fetch("/api/discovery-data", { method: "DELETE", signal: AbortSignal.timeout(8000) });
          if (!response.ok) throw new Error();
          setSelected(undefined); setRevision(value => value + 1);
        } catch { setError("Saved data could not be deleted. Try again."); }
        finally { setPending(false); }
      }}>Delete all my saved discovery data</Button></div>
    {error && <p role="alert">{error}</p>}
    {!data && !error && <p role="status">Loading saved data…</p>}
    {data && <>
      <section className="min-w-0"><h2 className="text-xl font-medium">Background searches</h2>
        {!data.jobs.length ? <p className="mt-3 text-sm">No saved background searches.</p> : <ul className="mt-3 grid gap-5">{data.jobs.map(job => <li key={job.id} className="min-w-0 border-b border-border pb-5">
          <p className="break-words">{job.query?.fullName ?? "Saved search"}{job.query?.domain ? " · " + job.query.domain : ""}</p>
          <p className="mt-1 text-sm text-muted-foreground">{job.state} · Expires {new Date(job.expires).toLocaleString()}</p>
          {job.progress.length > 0 && <p className="mt-1 text-sm">{job.progress.at(-1)!.provider}: {job.progress.at(-1)!.state}</p>}
          <div className="mt-3 flex flex-wrap gap-3">{job.state === "completed" && <Button size="sm" variant="outline" onClick={async () => {
            try { const response = await fetch("/api/discovery-jobs?id=" + job.id, { cache: "no-store" }); const body = await response.json(); if (!response.ok) throw new Error(); setSelected(body.result); }
            catch { setError("This saved search is unavailable or expired."); }
          }}>View saved results</Button>}
          {["queued", "running"].includes(job.state) && <Button size="sm" variant="outline" onClick={async () => {
            try { const response = await fetch("/api/discovery-jobs", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: job.id }) }); if (!response.ok) throw new Error(); setRevision(value => value + 1); }
            catch { setError("This search could not be canceled. Refresh its status."); }
          }}>Cancel background search</Button>}</div>
        </li>)}</ul>}
      </section>
      {selected && <section className="min-w-0" aria-label="Saved search results"><h2 className="text-xl font-medium">{selected.query.fullName}: saved results</h2>
        <p className="mt-2 text-sm text-muted-foreground">Observed {new Date(selected.checkedAt).toLocaleString()}. These are retained observations, not a new live check.</p>
        {!selected.results.length && <p className="mt-3">No qualifying public email was found in that search.</p>}
        {selected.results.map(result => <article key={result.email} className="mt-4 min-w-0 border-t border-border py-4"><h3 className="break-all font-medium">{result.email}</h3><p className="mt-1 text-sm">{result.discoveryMethod === "search_snippet" ? "Search snippet only" : "Published evidence"} · Mailbox not checked</p>
          <ul className="mt-3 grid gap-2">{result.evidence.map(source => <li key={source.url + source.provider}><a href={source.url} target="_blank" rel="noopener noreferrer" className="break-all text-sm underline">{source.url}<span className="sr-only"> (opens in a new tab)</span></a></li>)}</ul>
          <p className="mt-3 text-sm text-muted-foreground">Current employment and email ownership are unconfirmed.</p></article>)}
      </section>}
      <section><h2 className="text-xl font-medium">Saved contacts</h2>{!data.contacts.length ? <p className="mt-3 text-sm">No saved contacts.</p> : <ul className="mt-3 grid gap-3">{data.contacts.map(row => <li key={row.id} className="min-w-0 border-b border-border py-3"><p className="break-all">{row.email}</p><p className="mt-1 text-sm text-muted-foreground">{row.fullName ?? "Unclassified published address"} · Expires {new Date(row.expires).toLocaleString()} · Ownership unconfirmed</p>{row.evidence?.map(source => <a key={source.url + source.provider} href={source.url} target="_blank" rel="noopener noreferrer" className="mt-2 block break-all text-sm underline">{source.url}<span className="sr-only"> (opens in a new tab)</span></a>)}</li>)}</ul>}</section>
      <section><h2 className="text-xl font-medium">Saved verification checks</h2>{!data.verifications.length ? <p className="mt-3 text-sm">No saved checks.</p> : <ul className="mt-3 grid gap-3">{data.verifications.map(row => <li key={row.id} className="break-words border-b border-border py-3">{row.result.email}<p className="mt-1 text-sm">Checked {new Date(row.result.checkedAt).toLocaleString()} · Expires {new Date(row.expires).toLocaleString()}</p><p className="mt-1 text-sm text-muted-foreground">{row.result.checks.mailbox.detail}</p></li>)}</ul>}</section>
    </>}
    <Link href="/email-finder" className="text-sm underline underline-offset-4">Back to email finder</Link>
  </div>;
}
