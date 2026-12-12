import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/roboto-mono";
// Driver pages (Cal.com design): fonts download only where a rule uses them.
import "@fontsource/cal-sans";
import "@fontsource-variable/inter";
// Dashboard (Sentry design).
import "@fontsource-variable/rubik";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: { default: "Markisha · Parkir ITB Ganesha", template: "%s · Markisha" },
  description: "Ketersediaan parkir mobil fakultas ITB Ganesha secara langsung.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#1a2632" },
  ],
};

// Runs before first paint so a dark page never flashes light: stored choice, else the system setting.
const THEME_SCRIPT = `try{var t=localStorage.getItem("markisha-theme");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
