import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import "./brand.css";
import { ThemeProvider } from "@/components/theme-provider";
import { CrewMotionProvider } from "@/components/crew-motion";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_ORIGIN || "http://localhost:3000"),
  openGraph: { images: [{ url: "/brand/open-graph.png", width: 1200, height: 630, alt: "KnockMail — A little research. A better hello." }] },
  title: "KnockMail — A little research. A better hello.",
  description: "Find published professional emails, review public sources and make a thoughtful introduction.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col"><ThemeProvider><CrewMotionProvider>{children}</CrewMotionProvider></ThemeProvider></body>
    </html>
  );
}
