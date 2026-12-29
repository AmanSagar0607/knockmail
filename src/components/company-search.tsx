"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeftIcon, Building2Icon, SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CompanyLookup } from "@/lib/discovery";

export function CompanySearch({ initialName, onExit }: { initialName: string; onExit: (domain?: string) => void }) {
  const [result, setResult] = useState<CompanyLookup>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    return () => controller.current?.abort();
  }, []);

  return <div className="finder-workspace">
    <section className="finder-search" aria-labelledby="company-heading">
      <div className="finder-panel-heading"><Building2Icon aria-hidden="true" /><h2 id="company-heading">Search companies</h2></div>
      <form onSubmit={async event => {
        event.preventDefault();
        if (controller.current) return;
        const active = new AbortController();
        controller.current = active;
        setPending(true);
        setError("");
        setResult(undefined);
        try {
          const response = await fetch("/api/email-finder", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "companies", companyName: input.current?.value }),
            signal: AbortSignal.any([active.signal, AbortSignal.timeout(10000)]),
          });
          const body = await response.json();
          if (!response.ok) setError(response.status === 503 ? "Company lookup is unavailable. Try again or enter a domain manually." : body.message);
          else setResult(body);
        } catch {
          if (!active.signal.aborted) setError("Couldn’t reach company search. Try again or enter a domain manually.");
        } finally {
          controller.current = null;
          setPending(false);
        }
      }}>
        <fieldset className="finder-fields" disabled={pending}>
          <div className="finder-field">
            <label htmlFor="company-query">Company name</label>
            <Input ref={input} id="company-query" defaultValue={initialName} required minLength={2} maxLength={100} autoComplete="off"
              aria-describedby="company-help company-error" onChange={() => { setResult(undefined); setError(""); }} />
            <p id="company-help" className="finder-help">Wikidata receives the company name and may log it. No person’s name is needed.</p>
          </div>
          <Button className="finder-submit" type="submit"><SearchIcon aria-hidden="true" />{pending ? "Searching…" : "Find domains"}</Button>
        </fieldset>
        <div id="company-error" role="alert" className="finder-error">{error}</div>
        {pending && <button type="button" className="finder-cancel" onClick={() => controller.current?.abort()}>Cancel search</button>}
      </form>
      <Button variant="ghost" className="mt-2 min-h-11 w-full" onClick={() => onExit()}><ArrowLeftIcon aria-hidden="true" />Back to email finder</Button>
    </section>
    <section className="finder-results" aria-labelledby="company-results" aria-busy={pending}>
      <div className="finder-results-header"><h2 id="company-results">Company websites</h2><span>Wikidata</span></div>
      <p role="status" className="finder-help mt-4">{pending ? "Looking up company websites…" : result ?
        (result.candidates.length ? "Review the organization and source before choosing a domain. Listings can be outdated." : "No matching website found. Try another name or enter the domain in the finder.") : ""}</p>
      {!result && !pending && <div className="finder-empty"><span className="finder-state-icon"><Building2Icon aria-hidden="true" /></span>
        <h3>Find a company’s domain</h3><p>Search by organization name, then choose a website to use in the email finder.</p></div>}
      {result && <>
        <p className="finder-help mb-4">Checked {new Date(result.checkedAt).toLocaleString()} · Up to five Wikidata records</p>
        <ul className="finder-result-list">{result.candidates.map(item => <li key={item.domain} className="finder-result grid gap-2 [overflow-wrap:anywhere]">
          <h3 className="font-medium">{item.name}</h3>
          {item.description && <p className="finder-help">{item.description}</p>}
          <p className="font-mono text-sm">{item.domain}</p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <a className="text-sm underline underline-offset-4" href={item.source} target="_blank" rel="noopener noreferrer">Wikidata source<span className="sr-only"> for {item.name} (opens in a new tab)</span></a>
            <Button variant="outline" className="min-h-11" onClick={() => onExit(item.domain)}>Use domain<span className="sr-only"> {item.domain}</span></Button>
          </div>
        </li>)}</ul>
      </>}
    </section>
  </div>;
}
