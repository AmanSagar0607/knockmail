import { HomeHero } from "./brand-home";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getRuntimeConfig } from "@/server/runtime-config";
import { featureAvailable } from "@/server/config-schema";
import { WaitlistForm } from "./waitlist-form";
import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";
import { BrandCharacter } from "./brand-character";

export async function Landing({ page = "home" }: { page?: "home" | "waitlisted" }) {
  await connection();
  const config = getRuntimeConfig();
  if (page === "home" && featureAvailable(config, "EMAIL_FINDER")) return <HomeHero githubUrl={config.githubUrl} />;
  if (page === "home" && featureAvailable(config, "EMAIL_VERIFIER")) redirect("/email-verifier");
  if (page === "home" && featureAvailable(config, "DOMAIN_SEARCH")) redirect("/domain-search");
  if (config.mode === "waitlist" && page === "home") redirect("/waitlisted");
  if (config.mode !== "waitlist" && page === "waitlisted") redirect("/");
  const maintenance = config.mode === "maintenance";
  const privateBeta = config.mode === "private_beta";
  const preview = config.mode === "public" || config.mode === "public_beta";
  const accepting = featureAvailable(config, "WAITLIST");
  return <>
    <SiteHeader />
    <main id="main" className="waitlist-main page-container">
      <div className="waitlist-composition">
        <section aria-labelledby="hero-heading" className="waitlist-hero">
          <p className="waitlist-eyebrow">{maintenance ? "Temporarily unavailable" : privateBeta ? "Private beta" : preview ? "Public product preview · Discovery in development" : "Currently building · Early access"}</p>
          <div className={maintenance ? undefined : "hero-title-scene"}><h1 id="hero-heading" className="waitlist-headline">{maintenance ? "A short pause. Back soon." : <><span>Find emails.</span>{" "}<span className="waitlist-highlight">Open doors.</span></>}</h1>{!maintenance && <BrandCharacter character="guide" size={112} />}</div>
          <p className="waitlist-description">{maintenance ? "KnockMail is undergoing maintenance. Signups and other operations are paused. Please try again later." : "A free, open-source email finder for your next opportunity."}</p>
        </section>
        <section aria-label="Join the waitlist" className="waitlist-signup">
          {!accepting && <><h2 className="text-center text-lg font-medium">{maintenance ? "Signups are paused" : privateBeta ? "Access is restricted" : preview ? "The next chapter is being built." : "More soon."}</h2>
          <p className="mt-2 text-center text-sm leading-6 text-muted-foreground">{maintenance ? "Your existing signup is unaffected." : privateBeta ? "This release is private. Beta admission is not available on this instance yet." : preview ? "Email discovery is not available yet. Existing waitlist records are kept; new signup is closed in this mode." : "Waitlist signup is currently closed. Please check back later."}</p></>}
          {accepting && <WaitlistForm />}
        </section>
      </div>
    </main>
    <SiteFooter githubUrl={config.githubUrl} />
  </>;
}
