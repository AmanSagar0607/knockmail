"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRightIcon, CheckIcon, CopyIcon, ExternalLinkIcon, GlobeIcon, LoaderCircleIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RetentionOption } from "./retention-option";
import { Input } from "@/components/ui/input";
import { EmailVerifier } from "./email-verifier";
import type { DomainContact, DomainSearchResponse } from "@/lib/domain-search";

function DomainContactCard({ contact, verifierEnabled, smtpEnabled, reacherEnabled }: { contact: DomainContact; verifierEnabled: boolean; smtpEnabled: boolean; reacherEnabled: boolean }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [verifying, setVerifying] = useState(false);
  return <article className="finder-result">
    <div className="finder-result-labels"><span className="finder-public-label">Publicly found</span><span>{contact.kind === "role" ? "Role address" : "Unclassified address"}</span><span>Mailbox not checked</span></div>
    <div className="finder-address-row"><h3>{contact.email.slice(0, contact.email.lastIndexOf("@"))}<wbr />@{contact.domain}</h3>
      <Button type="button" variant="outline" size="sm" aria-label={`Copy ${contact.email}`} onClick={async () => {
        try { await navigator.clipboard.writeText(contact.email); setCopied(true); setCopyError(false); }
        catch { setCopyError(true); }
      }}>{copied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}{copied ? "Copied" : "Copy"}</Button>
    </div>
    <div className="finder-evidence"><h4>Public evidence</h4>{contact.evidence.map(source => <div key={source.url} className="finder-source">
      <a href={source.url} target="_blank" rel="noopener noreferrer">{source.url.replace(/^https:\/\//, "")}<ExternalLinkIcon aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span></a>
      <blockquote>{source.excerpt}</blockquote><p>Checked <time dateTime={source.observedAt}>{new Date(source.observedAt).toLocaleString()}</time></p>
    </div>)}</div>
    <ul className="finder-result-limits">{contact.limitations.map(limitation => <li key={limitation}>{limitation}</li>)}</ul>
    {(copied || copyError) && <p role="status" className="finder-help mt-3">{copyError ? "Clipboard access is unavailable. Select the address to copy it." : "Email address copied."}</p>}
    {verifierEnabled && <div className="verifier-discovery-action">
      <Button type="button" variant="outline" aria-expanded={verifying} aria-label={`${verifying ? "Close verification for" : "Verify"} ${contact.email}`} onClick={() => setVerifying(!verifying)}>{verifying ? "Close verification" : "Verify address"}</Button>
      {verifying && <section aria-label={`Check ${contact.email}`}><EmailVerifier initialEmail={contact.email} smtpEnabled={smtpEnabled} reacherEnabled={reacherEnabled} compact /></section>}
    </div>}
  </article>;
}

export function DomainSearch({ persistenceEnabled = false, retentionHours = 24, reacherEnabled = false, verifierEnabled = false, smtpEnabled = false }: { persistenceEnabled?: boolean; retentionHours?: number; reacherEnabled?: boolean; verifierEnabled?: boolean; smtpEnabled?: boolean }) {
  const [remember, setRemember] = useState(false);
  const [domain, setDomain] = useState("");
  const [pending, setPending] = useState(false);
  const [canceled, setCanceled] = useState(false);
  const [result, setResult] = useState<DomainSearchResponse>();
  const [error, setError] = useState<{ message: string; field?: string }>();
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const controller = useRef<AbortController | null>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => { if (error?.field === "domain" || (canceled && !pending)) field.current?.focus(); }, [error, canceled, pending]);
  const filtered = result?.results.filter(item => filter === "all" || item.kind === filter) ?? [];
  const totalPages = Math.max(1, Math.ceil(filtered.length / 10));
  const contacts = filtered.slice((page - 1) * 10, page * 10);
  return <div className="finder-workspace">
    <section className="finder-search" aria-labelledby="domain-search-heading">
      <div className="finder-panel-heading"><GlobeIcon aria-hidden="true" /><h2 id="domain-search-heading">Search a company domain</h2></div>
      <p className="finder-intro">Find addresses published on the company’s public website.</p>
      <form aria-busy={pending} onSubmit={async event => {
        event.preventDefault();
        if (controller.current) return;
        const active = new AbortController();
        controller.current = active;
        setPending(true); setCanceled(false); setError(undefined); setResult(undefined); setPage(1); setFilter("all");
        try {
          const response = await fetch("/api/domain-search", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ domain, ...(remember && persistenceEnabled ? { remember: true, retentionHours } : {}) }),
            signal: AbortSignal.any([active.signal, AbortSignal.timeout(23_000)]),
          });
          const body = await response.json();
          if (!response.ok) setError({ message: body.message ?? "The domain search could not be completed. Please try again.", field: body.field });
          else setResult(body);
        } catch {
          if (!active.signal.aborted) setError({ message: "The domain search could not be completed. Check your connection and try again." });
        } finally { controller.current = null; setPending(false); }
      }}>
        <fieldset disabled={pending} className="finder-fields">
          <div className="finder-field"><label htmlFor="domain-search-domain">Company domain</label>
            <Input ref={field} id="domain-search-domain" name="domain" required maxLength={300} autoComplete="off" autoCapitalize="none" spellCheck={false}
              value={domain} placeholder="company.com" onChange={event => { setDomain(event.target.value); setError(undefined); }}
              aria-invalid={error?.field === "domain"} aria-describedby={error?.field === "domain" ? "domain-search-error" : "domain-search-help"} />
            <p id="domain-search-help" className="finder-help">Use an official domain. We check public HTTPS pages on that website.</p>
          </div>
          <RetentionOption enabled={persistenceEnabled} checked={remember} onChange={setRemember} hours={retentionHours} />
          <Button type="submit" className="finder-submit">{pending ? <LoaderCircleIcon className="motion-safe:animate-spin" aria-hidden="true" /> : <GlobeIcon aria-hidden="true" />}{pending ? "Searching domain…" : "Search domain"}{!pending && <ArrowRightIcon aria-hidden="true" />}</Button>
        </fieldset>
        {pending && <button type="button" className="finder-cancel" onClick={() => { setCanceled(true); controller.current?.abort(); }}>Cancel domain search</button>}
        {error && <p id="domain-search-error" role="alert" className="finder-error">{error.message}</p>}
        <p className="finder-privacy">Addresses are not saved unless you choose to keep them. No mailbox probing or emails are sent during a domain search.</p>
      </form>
    </section>
    <section className="finder-results" aria-labelledby="domain-results-heading" aria-busy={pending}>
      <div className="finder-results-header"><h2 id="domain-results-heading">Domain search results</h2><span>Public sources</span></div>
      <p role="status" aria-live="polite" className="sr-only">{pending ? "Searching public company pages. This can take up to 20 seconds." : canceled ? "Domain search canceled. Your domain is preserved." : result?.status === "found" ? `${result.results.length} published addresses returned. Mailboxes have not been checked.` : result ? "No public email address found." : ""}</p>
      {pending ? <div className="finder-empty"><span className="finder-state-icon"><LoaderCircleIcon className="motion-safe:animate-spin" aria-hidden="true" /></span><h3>Checking public company pages</h3><p>Searching up to eight pages for published addresses. This can take up to 20 seconds.</p></div>
        : !result ? <div className="finder-empty"><span className="finder-state-icon"><GlobeIcon aria-hidden="true" /></span><h3>{canceled ? "Domain search canceled." : "Start with the company website."}</h3><p>{canceled ? "Your domain is preserved. You can start another search." : "Review published addresses, their sources and what remains unchecked."}</p><ol><li><span>1</span>Enter the official company domain.</li><li><span>2</span>Search a bounded set of public pages.</li><li><span>3</span>Review evidence before you reach out.</li></ol></div>
          : <>
            <p className="finder-query">Published addresses at <strong>{result.domain}</strong></p>
            <div className="domain-coverage-summary"><span>{result.results.length} returned {result.results.length === 1 ? "address" : "addresses"}</span><span>{result.coverage.pagesChecked} {result.coverage.pagesChecked === 1 ? "page" : "pages"} checked</span></div>
            {result.coverage.incomplete && <p className="domain-coverage-note">This search has limited coverage. Some pages or results could not be checked within the search limits.</p>}
            {result.status === "not_found" ? <div className="finder-empty"><GlobeIcon aria-hidden="true" /><h3>No public email address found.</h3><p>No matching published addresses were found in the pages checked. This does not establish that the company has no other addresses.</p></div> : <>
              <div className="domain-result-controls"><label htmlFor="domain-address-kind">Address type</label><select id="domain-address-kind" value={filter} onChange={event => { setFilter(event.target.value); setPage(1); }}>
                <option value="all">All addresses</option><option value="role">Role addresses</option><option value="unclassified">Unclassified addresses</option>
              </select></div>
              {contacts.length ? <><p className="finder-help mb-4">Showing {(page - 1) * 10 + 1}–{Math.min(page * 10, filtered.length)} of {filtered.length} returned addresses</p>
                <div className="finder-result-list">{contacts.map(contact => <DomainContactCard key={contact.email} contact={contact} verifierEnabled={verifierEnabled} smtpEnabled={smtpEnabled} reacherEnabled={reacherEnabled} />)}</div>
              </> : <div className="finder-empty"><h3>No addresses match this filter.</h3><p>Choose another address type to see the returned results.</p></div>}
              {totalPages > 1 && <nav aria-label="Domain result pages" className="domain-pagination">
                <Button type="button" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button><span>Page {page} of {totalPages}</span>
                <Button type="button" variant="outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</Button>
              </nav>}
            </>}
            <details className="finder-coverage"><summary>Pages checked ({result.sourcesChecked.length})</summary><ul>{result.sourcesChecked.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.url}<span className="sr-only"> (opens in a new tab)</span></a><p>Checked <time dateTime={source.observedAt}>{new Date(source.observedAt).toLocaleString()}</time></p></li>)}</ul></details>
            <div className="finder-limitations"><h3>Search limits and limitations</h3><p className="finder-help mt-2">{result.coverage.pagesAttempted} pages attempted · Up to {result.coverage.pageLimit} pages and {result.coverage.resultLimit} addresses per search</p><ul>{result.limitations.map(limitation => <li key={limitation}>{limitation}</li>)}</ul></div>
          </>}
    </section>
  </div>;
}
