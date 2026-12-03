import type { Metadata, Viewport } from "next";
import { Barlow, Bodoni_Moda } from "next/font/google";
import { addressOneLine, shop, sloganText } from "@/lib/shop";
import "./globals.css";

const barlow = Barlow({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const bodoni = Bodoni_Moda({
  variable: "--font-bodoni",
  subsets: ["latin"],
  style: "italic",
  axes: ["opsz"],
});

// Set NEXT_PUBLIC_SITE_URL to the live origin (https://...) so share images resolve to absolute URLs.
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
const title = `${shop.name} ${shop.address.suburb}`;

export const metadata: Metadata = {
  metadataBase: siteUrl ? new URL(siteUrl) : undefined,
  title,
  description: `${shop.name}, ${addressOneLine}. ${sloganText} Call ${shop.phone.display}.`,
  openGraph: {
    type: "website",
    locale: "en_AU",
    siteName: shop.name,
    title,
    description: `${sloganText} ${shop.address.street}, ${shop.address.suburb}.`,
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en-AU"
      className={`${barlow.variable} ${bodoni.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
