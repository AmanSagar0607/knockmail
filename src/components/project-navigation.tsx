"use client";

import Link from "next/link";
import { ArrowUpRightIcon, BookOpenIcon, ChevronDownIcon, CodeIcon, RouteIcon, ShieldCheckIcon } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const repository = "https://github.com/AmanSagar0607/knockmail";
export function ProjectNavigation() {
  return <DropdownMenu>
    <DropdownMenuTrigger className="project-menu-trigger">Project<ChevronDownIcon aria-hidden="true" /></DropdownMenuTrigger>
    <DropdownMenuContent align="end" sideOffset={8} className="site-project-menu">
      <DropdownMenuGroup>
        <DropdownMenuLabel className="px-3 pt-2 pb-1">Built in the open</DropdownMenuLabel>
        <DropdownMenuItem render={<a href={repository} />} className="project-menu-item">
          <CodeIcon aria-hidden="true" /><span><span className="project-menu-title">Source code</span><span className="project-menu-description">Follow KnockMail on GitHub</span></span><ArrowUpRightIcon className="project-menu-arrow" aria-hidden="true" />
        </DropdownMenuItem>
        <DropdownMenuItem render={<a href={`${repository}#readme`} />} className="project-menu-item">
          <BookOpenIcon aria-hidden="true" /><span><span className="project-menu-title">Documentation</span><span className="project-menu-description">Setup and project details</span></span><ArrowUpRightIcon className="project-menu-arrow" aria-hidden="true" />
        </DropdownMenuItem>
        <DropdownMenuItem render={<a href={`${repository}/blob/main/docs/ROADMAP.md`} />} className="project-menu-item">
          <RouteIcon aria-hidden="true" /><span><span className="project-menu-title">Roadmap</span><span className="project-menu-description">What we’re building next</span></span><ArrowUpRightIcon className="project-menu-arrow" aria-hidden="true" />
        </DropdownMenuItem>
      </DropdownMenuGroup>
      <DropdownMenuSeparator className="mx-2" />
      <DropdownMenuItem render={<Link href="/privacy" />} className="project-menu-item">
        <ShieldCheckIcon aria-hidden="true" /><span className="project-menu-title">Privacy notice</span>
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}
