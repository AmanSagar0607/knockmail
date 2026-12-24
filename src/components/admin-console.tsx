"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Settings = {
  mode: string | null; effectiveMode: string; configuredMode: string; version: number;
  signupEnabled: boolean; waitlistCount: number; operatorPinned: boolean;
};
type Signups = { entries: { email: string; created_at: string; referral_source: string }[]; count: number; page: number; hasMore: boolean };

export function AdminConsole() {
  const credential = useRef("");
  const [settings, setSettings] = useState<Settings>();
  const [signups, setSignups] = useState<Signups>();
  const [mode, setMode] = useState("waitlist");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function api(path: string, init?: RequestInit) {
    const response = await fetch(path, { ...init, cache: "no-store", signal: AbortSignal.timeout(15000), headers: {
      ...init?.headers, "Content-Type": "application/json", Authorization: `Bearer ${credential.current}`,
    } });
    if (response.status === 401) { credential.current = ""; setSettings(undefined); setSignups(undefined); }
    if (!response.ok) {
      const body = await response.json();
      throw new Error(body.message ?? "Request could not be completed.");
    }
    return response;
  }
  async function load(page = 1) {
    const current = await (await api("/api/admin/settings")).json() as Settings;
    setSettings(current);
    setMode(["waitlist", "public", "maintenance"].includes(current.effectiveMode) ? current.effectiveMode : "waitlist");
    if (current.effectiveMode === "maintenance") setSignups(undefined);
    else setSignups(await (await api(`/api/admin/waitlist?format=json&page=${page}`)).json());
  }
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setMessage("");
    try { await action(); } catch (error) {
      setMessage(error instanceof Error ? error.message : "Request failed. Please try again.");
    } finally { setBusy(false); }
  }

  return <div className="space-y-8" aria-busy={busy}>
    {!settings ? <form className="max-w-lg space-y-4" onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      credential.current = String(new FormData(form).get("token") ?? "");
      form.reset();
      void run(() => load());
    }}>
      <h1 className="text-3xl font-semibold">Instance administration</h1>
      <p className="text-sm leading-6 text-muted-foreground">Use your operator admin token. It stays in this tab’s memory; reload or sign out to clear it.</p>
      <label htmlFor="admin-token" className="block text-sm font-medium">Admin token</label>
      <Input id="admin-token" name="token" type="password" required minLength={32} maxLength={256} autoComplete="off" className="h-12 border-foreground/60" />
      <Button className="min-h-11" disabled={busy} type="submit">{busy ? "Checking…" : "Open administration"}</Button>
      <p className="text-sm leading-6 text-muted-foreground">An operator must configure ADMIN_EXPORT_TOKEN on the server. No token is embedded in this page.</p>
    </form> : <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><h1 className="text-3xl font-semibold">KnockMail administration</h1><p className="mt-2 text-sm text-muted-foreground">{settings.waitlistCount} saved signups · Current mode: {settings.effectiveMode}</p></div>
        <Button variant="outline" className="min-h-11" onClick={() => { credential.current = ""; setSettings(undefined); setSignups(undefined); setMessage(""); }}>Sign out</Button>
      </div>
      <section className="space-y-4 border-y py-7" aria-labelledby="release-heading">
        <h2 id="release-heading" className="text-xl font-semibold">Release control</h2>
        <p className="max-w-3xl text-sm leading-6 text-muted-foreground">Waitlist sends visitors to /waitlisted. Public shows the product preview homepage and closes signup. Discovery is not implemented; switching modes cannot launch it. Maintenance pauses visitor operations. No redeploy needed for these settings.</p>
        {settings.operatorPinned && <p className="font-medium">Environment pins this instance to {settings.configuredMode}. Change APP_RELEASE_MODE and restart to unlock this control.</p>}
        <form className="flex flex-wrap items-end gap-4" onSubmit={event => {
          event.preventDefault();
          void run(async () => {
            await api("/api/admin/settings", { method: "PATCH", body: JSON.stringify({ mode, version: settings.version }) });
            await load();
            setMessage("Release mode saved. Visitors see it on their next request.");
          });
        }}>
          <label className="space-y-2 text-sm font-medium" htmlFor="release-mode"><span className="block">Visitor experience</span>
            <select id="release-mode" value={mode} onChange={event => setMode(event.target.value)} className="h-12 min-w-56 rounded-lg border border-foreground/60 bg-background px-3 text-foreground" disabled={busy || settings.operatorPinned}>
              <option value="waitlist">Waitlist</option><option value="public">Public product preview</option><option value="maintenance">Maintenance</option>
            </select>
          </label>
          <Button type="submit" className="min-h-12" disabled={busy || settings.operatorPinned}>Save release mode</Button>
        </form>
        {!settings.signupEnabled && settings.effectiveMode === "waitlist" && <p className="text-sm leading-6">Signup is closed by environment policy. Production requires HTTPS origin and privacy contact; FEATURE_WAITLIST must also be true.</p>}
      </section>
      <section className="space-y-4" aria-labelledby="signups-heading">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="signups-heading" className="text-xl font-semibold">Saved waitlist</h2>
          <div className="flex gap-3">
            <Button variant="outline" className="min-h-11" disabled={busy} onClick={() => void run(() => load(signups?.page ?? 1))}>Refresh</Button>
            <Button variant="outline" className="min-h-11" disabled={busy || settings.effectiveMode === "maintenance"} onClick={() => void run(async () => {
              const response = await api("/api/admin/waitlist");
              const url = URL.createObjectURL(await response.blob());
              const link = document.createElement("a"); link.href = url; link.download = "knockmail-waitlist.csv";
              link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
              setMessage("CSV downloaded. Store it securely.");
            })}>Export CSV</Button>
          </div>
        </div>
        {settings.effectiveMode === "maintenance" ? <p>Exports and removals are paused. Change mode above to manage signups.</p> : !signups?.entries.length ? <p className="text-muted-foreground">No signups on this page.</p> : <>
          <div role="region" aria-label="Waitlist records" tabIndex={0} className="overflow-x-auto border">
            <table className="w-full text-left text-sm"><thead className="border-b"><tr><th className="p-3">Email</th><th className="p-3">Signed up</th><th className="p-3">Referral</th><th className="p-3">Action</th></tr></thead>
              <tbody>{signups.entries.map(entry => <tr key={entry.email} className="border-b last:border-0">
                <td className="break-all p-3">{entry.email}</td><td className="whitespace-nowrap p-3">{entry.created_at.slice(0, 10)}</td><td className="break-words p-3">{entry.referral_source || "—"}</td>
                <td className="p-3"><Button variant="outline" className="min-h-11" disabled={busy} aria-label={`Remove ${entry.email}`} onClick={() => {
                  if (!window.confirm(`Remove ${entry.email} from this waitlist?`)) return;
                  void run(async () => { await api("/api/admin/waitlist", { method: "DELETE", body: JSON.stringify({ email: entry.email }) }); await load(signups.page); setMessage("Signup removed."); });
                }}>Remove</Button></td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="flex items-center gap-4"><Button variant="outline" className="min-h-11" disabled={busy || signups.page <= 1} onClick={() => void run(() => load(signups.page - 1))}>Previous</Button><span className="text-sm">Page {signups.page}</span><Button variant="outline" className="min-h-11" disabled={busy || !signups.hasMore} onClick={() => void run(() => load(signups.page + 1))}>Next</Button></div>
        </>}
      </section>
    </>}
    <p role="status" aria-live="polite" className="min-h-6 text-sm font-medium">{message}</p>
  </div>;
}
