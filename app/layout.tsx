import type { Metadata } from "next";
import { APP_NAME, TAGLINE } from "@/lib/text";
import "./globals.css";

export const metadata: Metadata = { title: APP_NAME, description: TAGLINE };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
