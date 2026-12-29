import { AuthNavigation } from "./auth-navigation";
import { ThemeToggle } from "./theme-provider";
import { SiteBrand } from "./site-brand";
import { ProjectNavigation } from "./project-navigation";

export function SiteHeader() {
  return <>
    <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-background focus:p-4">Skip to content</a>
    <header className="site-header page-container">
      <SiteBrand />
      <nav aria-label="Main navigation" className="site-navigation">
        <ProjectNavigation />
        <AuthNavigation />
        <a href="https://github.com/AmanSagar0607/knockmail" className="site-github">GitHub<span aria-hidden="true"> ↗</span></a>
        <ThemeToggle />
      </nav>
    </header>
  </>;
}
