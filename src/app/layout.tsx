import { IBM_Plex_Mono, Space_Grotesk } from "next/font/google";

import { AppShell } from "@/components/layout/app-shell";
import { AppProviders } from "@/components/providers/app-providers";
import { getSessionPayload } from "@/services/session-service";

import "./globals.css";

const headingFont = Space_Grotesk({
  variable: "--font-heading",
  subsets: ["latin"],
});

const monoFont = IBM_Plex_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata = {
  title: "Policy Ledger",
  description: "Compliance portal for policy versions, acknowledgments, exceptions, and audit-ready reporting.",
};

/**
 * What this file does: Bootstraps global providers and the shared application shell for every page.
 * What calls it: Next.js App Router.
 * What it calls: `getSessionPayload()` plus the UI provider and shell components.
 * Junior pitfall: Fetching business data in the layout that should be page-scoped, which makes every navigation more expensive than necessary.
 */
export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await getSessionPayload();

  return (
    <html
      lang="en"
      className={`${headingFont.variable} ${monoFont.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <AppProviders>
          <AppShell viewer={session.viewer} profiles={session.profiles}>
            {children}
          </AppShell>
        </AppProviders>
      </body>
    </html>
  );
}
