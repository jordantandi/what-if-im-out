import type { Metadata } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import { business } from "@/lib/data";
import { APP_NAME, TAGLINE, fictionNotice } from "@/lib/text";
import "./globals.css";

const barlow = Barlow({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-barlow" });
const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-barlow-condensed",
});

export const metadata: Metadata = { title: APP_NAME, description: TAGLINE };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${barlow.variable} ${barlowCondensed.variable}`}>
      <body className="flex min-h-dvh flex-col">
        {children}
        <footer className="mt-auto border-t border-line px-5 py-6 text-center text-muted">
          {fictionNotice(business)}
        </footer>
      </body>
    </html>
  );
}
