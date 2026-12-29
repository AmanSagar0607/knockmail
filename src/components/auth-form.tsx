"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { ArrowRightIcon } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AuthForm({ mode, destination }: { mode: "login" | "signup"; destination: string }) {
  const signup = mode === "signup";
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    const values = new FormData(event.currentTarget);
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const credentials = { email: String(values.get("email")).trim(), password: String(values.get("password")) };
      const result = signup
        ? await authClient.signUp.email({ ...credentials, name: String(values.get("name")).trim() })
        : await authClient.signIn.email(credentials);
      if (result.error) {
        setError(result.error.status === 429 ? "Too many attempts. Please wait a moment and try again."
          : signup ? "Could not create your account. Check your details, or log in if you already have an account."
          : "Could not log in. Check your email and password and try again.");
        return;
      }
      window.location.replace(destination);
    } catch {
      setError("Could not connect. Check your connection and try again.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return <form onSubmit={submit} aria-busy={busy} className="auth-form">
    <fieldset disabled={busy} className="grid min-w-0 gap-5" onChange={() => setError("")}>
      <legend className="sr-only">{signup ? "Create your account" : "Log in to your account"}</legend>
      {signup && <div className="grid gap-2"><Label htmlFor="name">Name</Label><Input id="name" name="name" autoComplete="name" required maxLength={120} className="h-11" /></div>}
      <div className="grid gap-2"><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" autoComplete="email" required maxLength={254} className="h-11" aria-describedby={error ? "auth-error" : undefined} aria-invalid={!!error} /></div>
      <div className="grid gap-2"><Label htmlFor="password">Password</Label><Input id="password" name="password" type="password" autoComplete={signup ? "new-password" : "current-password"} required minLength={signup ? 8 : 1} maxLength={128} className="h-11" aria-describedby={[signup ? "password-help" : "", error ? "auth-error" : ""].filter(Boolean).join(" ") || undefined} aria-invalid={!!error} />{signup && <p id="password-help" className="text-sm text-muted-foreground">Use 8–128 characters.</p>}</div>
      <Button type="submit" className="finder-submit h-11">{busy ? (signup ? "Creating account…" : "Logging in…") : (signup ? "Create account" : "Log in")}<ArrowRightIcon aria-hidden="true" /></Button>
    </fieldset>
    <p id="auth-error" role="alert" className="text-sm leading-6 text-destructive">{error}</p>
    <p className="text-sm text-muted-foreground">{signup ? "Already have an account? " : "New to KnockMail? "}<Link href={(signup ? "/login" : "/signup") + "?next=" + encodeURIComponent(destination)} className="text-foreground underline underline-offset-4">{signup ? "Log in" : "Create an account"}</Link></p>
    {signup && <p className="text-xs leading-6 text-muted-foreground">Read our <Link href="/privacy" className="underline underline-offset-4">privacy notice</Link> to learn how we handle your data. Creating an account does not add you to the waitlist or grant beta admission.</p>}
  </form>;
}
