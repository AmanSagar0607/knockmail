import { MailStack } from "./mail-stack";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { authDestination } from "@/lib/auth-redirect";
import { AuthForm } from "./auth-form";
import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";

export async function AuthPage({ mode, searchParams }: { mode: "login" | "signup"; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const destination = authDestination((await searchParams).next);
  if (await auth.api.getSession({ headers: await headers() })) redirect(destination);
  const signup = mode === "signup";
  return <><SiteHeader /><main id="main" className="auth-main page-container">
    <div className="mail-welcome">
      <p>Find your next <em>introduction.</em></p>
      <button type="button" className="mail-opener" aria-label="Open envelope" aria-pressed="false"><MailStack number="K" title={signup ? "Hello!" : "For you."} /></button>
    </div>
    <section className="auth-panel" aria-labelledby="auth-heading">
      <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">← Back to KnockMail</Link>
      <p className="auth-eyebrow">Your next introduction starts here</p>
      <h1 id="auth-heading">{signup ? "Make yourself at home." : "Welcome back."}</h1>
      <p className="auth-intro">{signup ? "Create your KnockMail account with your email and a password." : "Log in to your KnockMail account to pick up where you left off."}</p>
      <AuthForm mode={mode} destination={destination} />
    </section>
  </main><SiteFooter /></>;
}
