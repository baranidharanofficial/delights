import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

/** The chunky display face the storefront headlines are set in. */
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Delights Cafe",
  description: "Milkshakes, fresh juices, mojitos, pizza, pasta, burgers and sandwiches.",
  /**
   * iOS ignores the web manifest for "Add to Home Screen" and reads this
   * block instead — without it, a pinned icon reopens inside Safari's chrome
   * rather than as its own standalone app.
   */
  appleWebApp: {
    capable: true,
    title: "Delights",
    statusBarStyle: "black-translucent",
  },
};

/**
 * The cream the storefront is painted in, handed to the browser as well, so the
 * address bar and the task switcher continue the page instead of framing it.
 *
 * `colorScheme` is what stops the UA from styling a form control or a scrollbar
 * for a dark page on top of a light one. The POS layout replaces both fields —
 * viewport exports merge from the root down, and the deepest segment wins.
 */
export const viewport: Viewport = {
  themeColor: "#FEEBBF",
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${bricolage.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
