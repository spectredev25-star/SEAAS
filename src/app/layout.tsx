import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "SEAAS | Examination Access & Assessment", template: "%s | SEAAS" },
  description: "A secure, auditable examination access and assessment foundation for higher education.",
  applicationName: "SEAAS",
  manifest: "/manifest.webmanifest",
  robots: { index: false, follow: false }
};

export const viewport: Viewport = { themeColor: "#18181b", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
