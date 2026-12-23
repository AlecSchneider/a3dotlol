import "~/styles/globals.css";

import { type Metadata, type Viewport } from "next";
import localFont from "next/font/local";

import { AnalyticsConsent } from "~/components/analytics-consent";
import { LegalFooter } from "~/components/legal-footer";
import { SiteHeader } from "~/components/site-header";
import { siteConfig } from "~/lib/seo";

// Self-hosted. The monospace fallbacks in globals.css share this font's
// character width, so an Arial-based fallback adjustment would do harm.
const plexMono = localFont({
  adjustFontFallback: false,
  display: "swap",
  src: [
    {
      path: "./fonts/ibm-plex-mono-latin-400-normal.woff2",
      style: "normal",
      weight: "400",
    },
    {
      path: "./fonts/ibm-plex-mono-latin-600-normal.woff2",
      style: "normal",
      weight: "600",
    },
  ],
  variable: "--font-plex-mono",
});

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#050505",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: siteConfig.title,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  authors: [{ name: "Alec Schneider", url: "/about" }],
  creator: "Alec Schneider",
  publisher: "Alec Schneider Solutions",
  alternates: {
    canonical: "/",
  },
  icons: [{ rel: "icon", url: "/favicon.svg", type: "image/svg+xml" }],
  openGraph: {
    title: siteConfig.title,
    description: siteConfig.description,
    url: "/",
    siteName: siteConfig.name,
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: siteConfig.title,
    description: siteConfig.description,
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html className={plexMono.variable} lang="en">
      <body>
        <SiteHeader />
        {children}
        <LegalFooter />
        <AnalyticsConsent />
      </body>
    </html>
  );
}
