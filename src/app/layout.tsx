import "@radix-ui/themes/styles.css";
import "./globals.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Theme } from "@radix-ui/themes";

export const metadata: Metadata = {
  title: "whatsmynextline - live coaching for sales calls",
  description:
    "Live sales coaching from your own files and playbook. Transcript and cues saved after every call.",
  applicationName: "whatsmynextline",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Theme
          appearance="light"
          accentColor="gray"
          grayColor="gray"
          radius="large"
          scaling="100%"
          className="app-theme"
        >
          {children}
        </Theme>
      </body>
    </html>
  );
}
