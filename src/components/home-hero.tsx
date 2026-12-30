import "./home-paper.css";
import { FooterCrowd } from "./footer-crowd";
import Link from "next/link";
import { ArrowRightIcon, ArrowUpRightIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";
import { MailStack } from "./mail-stack";
import { MailSorter } from "./mail-sorter";

const titles = ["Hello there.", "A clue.", "Let’s talk."];
const steps = [
  { number: "01", title: "Start with a name.", text: "Bring a full name and a company domain. Not sure of the domain? Confirm the company before you search." },
  { number: "02", title: "Follow the source.", text: "Look for a published address alongside the name. Review the public pages, checked dates and search limitations." },
  { number: "03", title: "Make it personal.", text: "Use the context to plan your introduction. A published address doesn’t prove mailbox ownership or delivery." },
];

export function HomeHero({ githubUrl }: { githubUrl?: string }) {
  return <><SiteHeader /><main id="main" className="home-main paper-home">
    <section className="home-hero page-container" aria-labelledby="home-heading">
      <div className="hero-editorial">
        <p className="hero-category">Open-source email discovery</p>
        <h1 id="home-heading"><span>Job hunters, go straight</span>{" "}<span>to the recruiter.</span></h1>
        <div className="hero-caption">
          <p>Find published work emails, check the source, and make your next introduction.</p>
          <div className="home-actions"><Link href="/email-finder" className={buttonVariants({ className: "home-primary" })}>Open email finder <ArrowRightIcon aria-hidden="true" /></Link><a href="#home-how" className="home-how-link">How it works <span aria-hidden="true">↓</span></a></div>
          <p className="hero-agent-note">Search here today. Direct access for AI agents is coming.</p>
        </div>
        <a href="#questions" className="hero-questions">Questions <span aria-hidden="true">↘</span></a>
      </div>
      <MailSorter titles={titles}>
      <div className="home-letters" role="group" aria-label="Open a letter to explore each step">
        {titles.map((title, index) =>
          <button type="button" className="home-letter" key={title} aria-pressed="false" aria-label={"Open letter " + steps[index].number + " — " + steps[index].title}>
            <span className="folio"><b>{steps[index].number}</b> {["Find a person", "Check the source", "Reach out"][index]}</span>
            <MailStack number={steps[index].number} title={title} />
          </button>)}
      </div>
      </MailSorter>
      <div className="home-footnote"><span>Real sources. Clear limitations.</span><span>Professional email discovery, with context.</span></div>
    </section>
    <section id="home-how" className="home-how page-container" aria-labelledby="home-how-heading">
      <div className="home-section-intro"><p>Before you say hello</p><h2 id="home-how-heading">A little research.<br /><span>A better introduction.</span></h2><p>Find what’s public. Understand what it tells you. Decide where to go next.</p></div>
      <ol className="home-steps">{steps.map(step => <li key={step.number}><span className="home-step-number">{step.number}</span><h3>{step.title}</h3><p>{step.text}</p>
        <div className="paper-sample"><small>Example &nbsp; / &nbsp; {step.number}</small>
          <strong>{["Alex Morgan", "alex@example.org", "Hello, Alex."][Number(step.number)-1]}</strong>
          <span>{["Company domain · example.org", "Published on example.org/team", "I enjoyed your talk on accessible design."][Number(step.number)-1]}</span>
        </div></li>)}</ol>
    </section>
    <section className="paper-demo page-container" aria-labelledby="sample-title">
      <h2 id="sample-title">One address.<span>What do we know?</span></h2>
      <div className="paper-desk">
        <div className="paper-record">
          <small>Sample discovery result</small>
          <h3>Alex Morgan</h3><p>alex@example.org</p>
          <details open><summary>Public evidence</summary><p>example.org/team</p><blockquote>“Alex Morgan · Design lead · alex@example.org”</blockquote></details>
          <details><summary>Mailbox status</summary><p>Unchecked. A name beside an address doesn’t establish who owns the mailbox or whether it receives mail.</p></details>
        </div>
        <div className="paper-slip"><b aria-hidden="true">K.</b><small>Field note № 01</small>
          <p>Read the source before you write.</p><span>Check the person’s role and company. Names can be shared, and people change jobs.</span>
        </div>
      </div>
    </section>
    <section className="paper-questions page-container" id="questions">
      <h2>Before you <span>say hello.</span></h2>
      <div>{[
        ["Is KnockMail free?", "The core finder is open source. You can run it yourself without a paid search API. Search limits apply."],
        ["Can my AI agent use KnockMail?", "Direct access for AI agents is planned. For now, use the email finder on this site. The public API and MCP connection are not available yet."],
        ["Where do addresses come from?", "KnockMail checks public company pages. You can also choose to send the name to GitHub and GitLab to check public developer profiles."],
        ["What if there’s no match?", "Review which pages were checked and confirm the name and official domain. Some directories are private or block automated requests."],
        ["Does KnockMail send email?", "No. You decide whether to contact someone and write the message in your own email app."],
        ["Are my searches saved?", "By default, results stay in your browser. When the operator enables saved data, you can choose to retain results or background searches for a limited period and delete them from your account. External providers may retain queries under their own policies."]
      ].map(([question,answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>
    </section>
    <section className="home-closing page-container" aria-label="Start email discovery"><p>Your next introduction<br /><span>starts with a name.</span></p><Link href="/email-finder" className="home-closing-link">Open email finder <ArrowUpRightIcon aria-hidden="true" /></Link><span className="home-closing-note">Login required. Results are not saved by default.</span></section>
  </main><FooterCrowd /><SiteFooter githubUrl={githubUrl} /></>;
}
