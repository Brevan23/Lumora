import type { Metadata } from "next";
import { Fraunces, Inter } from "next/font/google";
import "./globals.css";
import { MetaPixel } from "@/components/MetaPixel";
import { FreeShippingPopup } from "@/components/site/FreeShippingPopup";
import { BRAND } from "@/lib/constants";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const TITLE = `${BRAND}, photo lithophanes made in Canada`;
const DESCRIPTION =
  "Your photograph as a lithophane: a white relief plate that glows when lit, set in a black frame with its own light. Made in Canada.";

export const metadata: Metadata = {
  // Absolute-URL base for the file-based opengraph-image / twitter-image.
  metadataBase: new URL(process.env.APP_BASE_URL || "http://localhost:3000"),
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${fraunces.variable} ${inter.variable}`}>
      <body className="bg-night font-sans text-ink antialiased">
        {/* First in the body so its afterInteractive effect defines window.fbq
            before any child's effect tries to track an event. */}
        <MetaPixel />
        {children}
        <FreeShippingPopup />
      </body>
    </html>
  );
}
