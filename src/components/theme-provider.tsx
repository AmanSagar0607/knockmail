"use client";

import { ThemeProvider as NextThemeProvider, useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { MoonIcon, SunIcon } from "lucide-react";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return <NextThemeProvider attribute="class" defaultTheme="system" enableSystem>{children}</NextThemeProvider>;
}

export function ThemeToggle() {
  const { setTheme } = useTheme();
  return <Button variant="ghost" size="icon" className="size-11" aria-label="Switch theme" title="Switch theme" onClick={() => {
    setTheme(document.documentElement.classList.contains("dark") ? "light" : "dark");
  }}><MoonIcon className="dark:hidden" aria-hidden="true" /><SunIcon className="hidden dark:block" aria-hidden="true" /></Button>;
}
