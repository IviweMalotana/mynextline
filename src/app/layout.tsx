import "./globals.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "NextLine - live coaching for sales calls",
  description:
    "Live sales coaching from your own files and playbook. Transcript and cues saved after every call.",
  applicationName: "NextLine",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
