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

const TITLE = `${BRAND} · Custom Photo Lithophanes`;
const DESCRIPTION =
  "Turn a favourite photo into a glowing keepsake. Hand-crafted custom photo lithophanes.";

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
      <body className="bg-ivory font-sans text-ink antialiased">
        {children}
        <FreeShippingPopup />
        <MetaPixel />
      </body>
    </html>
  );
}
