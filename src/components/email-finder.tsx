"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRightIcon, CheckIcon, CopyIcon, ExternalLinkIcon, LoaderCircleIcon, SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { DiscoveryResponse } from "@/lib/discovery";
import { EmailVerifier } from "./email-verifier";
import { RetentionOption } from "./retention-option";
import { waitForDiscoveryJob, type JobProgress, type PartialDiscoveryContact } from "@/lib/discovery-jobs";
import Link from "next/link";
import { BrandCharacter } from "./brand-character";
import { CompanySearch } from "./company-search";

export function EmailFinder({ persistenceEnabled = false, jobsEnabled = false, retentionHours = 24, reacherEnabled = false, tinyFishEnabled = false, hasDataEnabled = false, companyEnabled = false, verifierEnabled = false, smtpEnabled = false }: { persistenceEnabled?: boolean; jobsEnabled?: boolean; retentionHours?: number; reacherEnabled?: boolean; tinyFishEnabled?: boolean; hasDataEnabled?: boolean; companyEnabled?: boolean; verifierEnabled?: boolean; smtpEnabled?: boolean }) {
  const [remember, setRemember] = useState(false);
  const [background, setBackground] = useState(false);
  const [progress, setProgress] = useState<JobProgress[]>([]);
  const [partial, setPartial] = useState<PartialDiscoveryContact[]>([]);
  const jobRef = useRef<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [fast, setFast] = useState(true);
  const [bluesky, setBluesky] = useState(false);
  const [publicProfiles, setPublicProfiles] = useState(false);
  const [hasData, setHasData] = useState(false);
  const [tinyFish, setTinyFish] = useState(false);
  const [domain, setDomain] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [mode, setMode] = useState("domain");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<DiscoveryResponse>();
  const [error, setError] = useState<{ message: string; field?: string }>();
  const [copied, setCopied] = useState("");
  const [copyError, setCopyError] = useState(false);
  const [verifying, setVerifying] = useState("");
  const controller = useRef<AbortController | null>(null);
  const domainRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const companyRef = useRef<HTMLInputElement>(null);
  const emptyTitle = result?.coverage?.incomplete ? "No match in the pages checked." : "No public email address found.";
  const needsDomain = result?.status === "needs_domain";
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (needsDomain) domainRef.current?.focus();
  }, [needsDomain]);
  useEffect(() => {
    if (error?.field === "fullName") nameRef.current?.focus();
    if (error?.field === "domain") domainRef.current?.focus();
    if (error?.field === "companyName") companyRef.current?.focus();
  }, [error]);

  const [lookingUp, setLookingUp] = useState(false);
  if (lookingUp) return <CompanySearch initialName={mode === "company" ? companyName : ""} onExit={selected => {
    setLookingUp(false);
    if (selected) {
      setMode("domain");
      setDomain(selected);
      setResult(undefined);
      setError(undefined);
    }
    requestAnimationFrame(() => nameRef.current?.focus());
  }} />;

  return <div className="finder-workspace">
    <section className="finder-search" aria-labelledby="finder-form-heading">
      <div className="finder-panel-heading"><SearchIcon aria-hidden="true" /><h2 id="finder-form-heading">Find a professional email</h2></div>
      <p className="finder-intro">Start with a person and the company they work for.</p>
      {companyEnabled && <Button type="button" variant="outline" className="mt-4 min-h-11 w-full" disabled={pending} onClick={() => setLookingUp(true)}>Search companies <ArrowRightIcon aria-hidden="true" /></Button>}
      <form aria-busy={pending} onChange={() => setError(undefined)} onSubmit={async event => {
        event.preventDefault();
        if (controller.current) return;
        const active = new AbortController();
        controller.current = active;
        setPending(true);
        setError(undefined);
        setCopied("");
        setCopyError(false);
        setVerifying("");
        setResult(undefined); setProgress([]); setPartial([]); jobRef.current = null;
        try {
          const input = { fullName, fast, ...(remember && persistenceEnabled ? { remember: true, retentionHours } : {}), ...(tinyFish && domain ? { tinyFish: true } : {}), ...(hasData && domain ? { hasData: true } : {}), ...(publicProfiles ? { publicProfiles } : {}), ...(bluesky ? { bluesky: true } : {}), ...(mode === "company" ? { companyName, ...(domain ? { domain } : {}) } : { domain }) };
          const useBackground = background && jobsEnabled && !!domain;
          const response = await fetch(useBackground ? "/api/discovery-jobs" : "/api/email-finder", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify(useBackground ? { consent: true, retentionHours, input } : input),
            signal: AbortSignal.any([active.signal, AbortSignal.timeout(38_000)]),
          });
          const body = await response.json();
          if (!response.ok) setError({ message: body.message ?? "The search could not be completed. Please try again.", field: body.field });
          else if (useBackground) {
            jobRef.current = body.id;
            setResult(await waitForDiscoveryJob(body.id, active.signal, setProgress, setPartial));
          } else setResult(body);
        } catch (failure) {
          if (!active.signal.aborted) setError({ message: background ? failure instanceof Error ? failure.message : "Check the saved search from your account." : "The search could not be completed. Check your connection and try again." });
        } finally {
          controller.current = null;
          setPending(false);
        }
      }}>
        <fieldset disabled={pending} className="finder-fields">
          <div className="finder-field">
            <label htmlFor="finder-name">Full name</label>
            <Input ref={nameRef} id="finder-name" name="fullName" value={fullName} onChange={event => setFullName(event.target.value)} required minLength={2} maxLength={100} autoComplete="off" placeholder="e.g. Alex Morgan" aria-invalid={error?.field === "fullName"} aria-describedby={error?.field === "fullName" ? "finder-error" : undefined} />
          </div>
          <div className="finder-field">
            <label htmlFor="finder-mode">Company information</label>
            <select id="finder-mode" value={mode} onChange={event => {
              setMode(event.target.value);
              setDomain("");
              setResult(undefined);
            }}>
              <option value="domain">I know the official domain</option>
              <option value="company">I have a company name</option>
            </select>
          </div>
          {mode === "company" && <div className="finder-field">
            <label htmlFor="finder-company">Company name</label>
            <Input ref={companyRef} id="finder-company" name="companyName" value={companyName} onChange={event => setCompanyName(event.target.value)} required minLength={2} maxLength={100} autoComplete="off" placeholder="Company name" aria-invalid={error?.field === "companyName"} aria-describedby="finder-company-help" />
            <p id="finder-company-help" className="finder-help">You’ll confirm the official domain before we search.</p>
          </div>}
          {(mode === "domain" || needsDomain || (mode === "company" && domain)) && <div className="finder-field">
            <label htmlFor="finder-domain">{mode === "company" ? "Confirm the official domain" : "Official company domain"}</label>
            <Input ref={domainRef} id="finder-domain" name="domain" value={domain} onChange={event => setDomain(event.target.value)} required maxLength={300} autoCapitalize="none" spellCheck={false} autoComplete="off" placeholder="company.com" aria-invalid={error?.field === "domain"} aria-describedby={error?.field === "domain" ? "finder-error" : "finder-domain-help"} />
            <p id="finder-domain-help" className="finder-help">Use the company’s own website. We check public HTTPS pages on this domain.</p>
          </div>}
          <Button type="submit" className="finder-submit">{pending ? <LoaderCircleIcon aria-hidden="true" className="motion-safe:animate-spin" /> : <SearchIcon aria-hidden="true" />}{pending ? "Searching public pages…" : mode === "company" && !domain ? "Confirm company" : "Find email"}{!pending && <ArrowRightIcon aria-hidden="true" />}</Button>
          <div className="brand-source-options" role="group" aria-labelledby="source-options-title"><h3 id="source-options-title">Search preferences</h3>
          <label className="finder-help"><input type="checkbox" checked={fast} onChange={event => setFast(event.target.checked)} /> Stop after the first published candidate</label>
          <p className="finder-help">Checks company pages for up to five seconds and stops earlier after a candidate. Uncheck for more evidence. Selected search services have their own limits.</p>
          <label className="finder-help"><input type="checkbox" checked={bluesky} onChange={event => setBluesky(event.target.checked)} /> Include Bluesky public profiles</label>
          <p className="finder-help">Sends the name to Bluesky public search. Only exact-name profiles with an explicit matching company email in their bio qualify. No API key needed.</p>
          <label className="finder-help"><input type="checkbox" checked={publicProfiles} onChange={event => setPublicProfiles(event.target.checked)} /> Include public developer profiles</label>
          <p className="finder-help">Sends the name to GitHub and GitLab. GitLab may require server configuration. Only public profiles matching the full name and exact email domain qualify.</p>
          {tinyFishEnabled && <div className="grid gap-1">
            <label className="finder-help flex min-h-11 items-center gap-2">
              <input type="checkbox" aria-describedby="tinyfish-help" checked={tinyFish}
                onChange={event => setTinyFish(event.target.checked)} />
              Include TinyFish search snippets
            </label>
            <p id="tinyfish-help" className="finder-help">Searches public sites, including LinkedIn, via TinyFish using the name and company domain. Up to two queries per lookup. Requires the operator&apos;s free Hobby allowance; shared limits apply. Snippets may be outdated.</p>
          </div>}
          {hasDataEnabled && <div className="grid gap-1">
            <label className="finder-help flex min-h-8 items-center gap-2">
              <input type="checkbox" aria-describedby="hasdata-help" checked={hasData}
                onChange={event => setHasData(event.target.checked)} />
              Include Google snippets via HasData
            </label>
            <p id="hasdata-help" className="finder-help">Sends the name and domain to HasData for Google search. Uses one of six shared daily lookups.</p>
          </div>}
          </div>
          <RetentionOption enabled={persistenceEnabled && !background} checked={remember} onChange={setRemember} hours={retentionHours} />
          {jobsEnabled && <div className="grid gap-1"><label className="finder-help flex min-h-11 items-center gap-2"><input type="checkbox" checked={background} onChange={event => setBackground(event.target.checked)} aria-describedby="background-discovery-help" />Run in background and keep this search for {retentionHours} hours</label><p id="background-discovery-help" className="finder-help">Stores the name, domain, selected sources and results in your account until expiry. Confirm a company domain first. You can cancel or delete it from Saved data.</p></div>}

        </fieldset>
        {pending && <button type="button" className="finder-cancel" onClick={() => {
          controller.current?.abort(); setPartial([]);
          if (jobRef.current) void fetch("/api/discovery-jobs", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: jobRef.current }), signal: AbortSignal.timeout(8000) }).catch(() => setError({ message: "Check Saved data to confirm whether the background search stopped." }));
        }}>Cancel search</button>}
        {error && <p id="finder-error" role="alert" className="finder-error">{error.message}</p>}
        <p className="finder-privacy">Searches stay in your browser unless you choose to keep results or run a background search. External providers may retain queries. <Link href="/discovery-history" className="underline">Saved data</Link></p>
      </form>
    </section>

    <section className="finder-results" aria-labelledby="finder-results-heading" aria-busy={pending}>
      <div className="finder-results-header"><h2 id="finder-results-heading">Discovery results</h2><span>Public sources</span></div>
      <p role="status" aria-live="polite" className="sr-only">{pending ? "Searching public company pages. This can take up to 35 seconds." : result?.status === "found" ? `${result.results.length} candidate ${result.results.length === 1 ? "address" : "addresses"} found. Mailboxes have not been checked.` : result?.status === "not_found" ? emptyTitle : needsDomain ? "Confirm the company's official domain to continue." : ""}</p>
      {pending && progress.length > 0 && <p className="finder-help" role="status">{progress.at(-1)!.provider}: {progress.at(-1)!.state}. <Link href="/discovery-history" className="underline">View saved search</Link></p>}
      {pending && partial.length > 0 && <div className="mt-4 grid gap-3" aria-label="Candidates found so far"><h3>Public candidates found so far</h3>{partial.map(contact => <div key={contact.email} className="min-w-0 border-t border-border py-3"><p className="break-all">{contact.email}</p><p className="finder-help">Preliminary evidence. Identity and mailbox not checked.</p>{contact.evidence.slice(0, 2).map(source => <a key={source.url + source.provider} href={source.url} target="_blank" rel="noopener noreferrer" className="block break-all text-sm underline">{source.url}<span className="sr-only"> (opens in a new tab)</span></a>)}</div>)}</div>}
      {pending ? <div className="finder-empty">
        <BrandCharacter state="working" size={150} />
        <h3>Checking public company pages</h3><p>Looking for the person’s name alongside a published address. This can take up to 35 seconds.</p>
      </div> : !result ? <div className="finder-empty">
        <BrandCharacter state={error ? "error" : "idle"} eager size={180} /><h3>A source for every introduction.</h3>
        <p>Find published contact information and review the evidence before you reach out.</p>
        <ol><li><span>1</span>Enter the person’s full name.</li><li><span>2</span>Confirm the company’s official domain.</li><li><span>3</span>Review the source and check limitations.</li></ol>
      </div> : needsDomain ? <div className="finder-empty finder-clarification"><h3>Let’s confirm the right company.</h3>
        <p>Enter the official domain for <strong>{result.query.companyName}</strong> in the form. Companies with similar names can have different websites.</p>
      </div> : <>
        <p className="finder-query">Results for <strong>{result.query.fullName}</strong> at <strong>{result.query.domain}</strong></p>
        {result.coverage?.timeBudgetReached && <div className="finder-search-notice" role="note"><strong>The fast search reached its time limit.</strong><p>Turn off “Stop after the first published candidate” and run the search again to check more company content. Additional pages may still have no published match.</p></div>}
        {result.coverage && <p className="finder-help">{result.coverage.incomplete && <strong>Partial search. </strong>}
          {result.coverage.attemptedPages ? `Checked ${result.coverage.checkedPages} of ${result.coverage.attemptedPages} attempted pages.` : result.coverage.stoppedAfterMatch ? "Company crawl stopped after a candidate was found." : result.coverage.timeBudgetReached ? "Company-page time limit reached." : "Company website unavailable."}
        </p>}
        {Object.entries(result.coverage?.skippedPages ?? {}).map(([reason, count]) =>
          <p key={reason} className="finder-help">{reason} ({count})</p>)}
        {result.tinyFish && <p className="finder-help my-3"><strong>TinyFish search snippets</strong> - {result.tinyFish.issue ?? `${result.tinyFish.checked} snippets checked, ${result.tinyFish.matched} matches`}</p>}
        {result.hasData && <p className="finder-help my-3"><strong>Google snippets via HasData</strong> · {result.hasData.issue ??
          `${result.hasData.checked} results reviewed · ${result.hasData.matched} matched`}</p>}
        {result.profiles && <ul className="finder-result-limits">{result.profiles.map(source =>
          <li key={source.provider}><strong>{source.provider}</strong> &middot; {source.status} &middot; {source.checked} {source.checked === 1 ? "profile" : "profiles"} reviewed &middot; {source.matched} matched
            {Object.entries(source.skipped ?? {}).map(([reason, count]) => <div key={reason}>{reason} ({count})</div>)}
            {source.issue && <div>{source.issue}</div>}
          </li>)}</ul>}
        {result.status === "not_found" ? <div className="finder-empty"><SearchIcon aria-hidden="true" /><h3>{emptyTitle}</h3><p>We could not find the name and a published address together. Private directories and hidden email fields are outside this search. An employee directory may require sign-in.</p><p>Check the spelling and confirm the person’s work-email domain. A company’s information website can use a different domain from its email addresses.</p></div> :
          <div className="finder-result-list">{result.results.map(item => <article key={item.email} className="finder-result">
            <div className="finder-result-labels"><span className="finder-public-label">{item.discoveryMethod === "search_snippet" ? "Search snippet only" : "Publicly found"}</span><span>Mailbox not checked</span></div>
            <div className="finder-address-row"><h3>{item.email.split("@")[0]}<wbr />@{item.email.split("@")[1]}</h3><Button type="button" variant="outline" size="sm" aria-label={`Copy ${item.email}`} onClick={async () => {
              try { await navigator.clipboard.writeText(item.email); setCopied(item.email); setCopyError(false); }
              catch { setCopyError(true); }
            }}>{copied === item.email ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}{copied === item.email ? "Copied" : "Copy"}</Button></div>
            <dl className="finder-checks"><div><dt>Email syntax</dt><dd>Valid</dd></div><div><dt>Domain mail records</dt><dd>{item.checks.mx === "present" ? "Present" : item.checks.mx === "missing" ? "Not found" : "Unknown"}</dd></div><div><dt>Mailbox</dt><dd>Not checked</dd></div></dl>
            <div className="finder-evidence"><h4>Public evidence</h4>{item.evidence.map(source => <div key={source.url + (source.provider ?? "page")} className="finder-source"><p>{source.snippet ? source.provider === "tinyfish" ? "TinyFish search snippet - Check the original page" : "Google snippet via HasData - Check the original page" : source.engine === "crawl4ai" ? "Company page - Crawl4AI extraction" : source.engine === "structured_data" ? "Company page - Structured metadata" : source.provider === "bluesky" ? "Bluesky public profile biography" : source.provider === "github" ? "GitHub public profile" : source.provider === "gitlab" ? "GitLab public profile" : "Public page - Standard extraction"}</p>{source.thirdParty && <p>Third-party source. Current employment and email ownership are unconfirmed.</p>}<a href={source.url} target="_blank" rel="noopener noreferrer">{source.url.replace(/^https:\/\//, "")}<ExternalLinkIcon aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span></a><blockquote>{source.excerpt}</blockquote><p>Checked <time dateTime={source.observedAt}>{new Date(source.observedAt).toLocaleString()}</time></p></div>)}</div>
            {item.assessment && <p className="finder-help">Evidence basis: {item.assessment.basis.replaceAll("_", " ")}. Identity unconfirmed; no accuracy percentage is assigned.</p>}<ul className="finder-result-limits">{item.limitations.map(limitation => <li key={limitation}>{limitation}</li>)}</ul>
            {verifierEnabled && <div className="verifier-discovery-action"><Button type="button" variant="outline" aria-expanded={verifying === item.email} onClick={() => setVerifying(verifying === item.email ? "" : item.email)}>{verifying === item.email ? "Close verification" : "Verify address"}</Button>
              {verifying === item.email && <section aria-label="Check discovered address"><EmailVerifier key={item.email} initialEmail={item.email} smtpEnabled={smtpEnabled} reacherEnabled={reacherEnabled} persistenceEnabled={persistenceEnabled} retentionHours={retentionHours} compact /></section>}</div>}
          </article>)}</div>}
        {(copied || copyError) && <p role="status" className="finder-help">{copyError ? "Clipboard access is unavailable. Select the address to copy it." : "Email address copied."}</p>}
        <details className="finder-coverage"><summary>Pages checked ({result.sourcesChecked.length})</summary><ul>{result.sourcesChecked.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer"><span>{source.url}</span><ExternalLinkIcon aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span></a></li>)}</ul></details>
        <div className="finder-limitations"><h3>What this search confirms</h3><ul>{result.limitations.map(limitation => <li key={limitation}>{limitation}</li>)}</ul></div>
      </>}
    </section>
  </div>;
}
