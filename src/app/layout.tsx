import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import type { ReactNode } from "react";

import { AppProviders } from "@/app/providers/app-providers";

import "./globals.css";

export const metadata: Metadata = {
  title: { default: "cheburDefi", template: "%s · cheburDefi" },
  description: "A personal workspace for DeFi portfolio and risk monitoring.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${GeistMono.variable} antialiased`}
      suppressHydrationWarning
    >
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
