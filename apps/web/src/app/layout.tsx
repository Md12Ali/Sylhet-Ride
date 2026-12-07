import type { Metadata, Viewport } from "next";
import { Hind_Siliguri, Plus_Jakarta_Sans } from "next/font/google";
import { I18nProvider } from "@/i18n/I18nProvider";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });
const hind = Hind_Siliguri({ subsets: ["bengali", "latin"], weight: ["400", "500", "600", "700"], variable: "--font-hind", display: "swap" });

export const metadata: Metadata = {
  title: "Sylhet Ride — Book a CNG across Sylhet",
  description: "Know your fare before you travel. Book verified CNG auto-rickshaw drivers in Sylhet. Pay by cash or bKash.",
  applicationName: "Sylhet Ride",
  icons: { icon: "/icon.svg" },
  openGraph: {
    title: "Sylhet Ride",
    description: "Your City. Your Ride. Your Fare.",
    locale: "en_BD",
    alternateLocale: ["bn_BD"],
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#052e1c",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${jakarta.variable} ${hind.variable}`}>
      <body className="antialiased">
        <I18nProvider>{children}</I18nProvider>
      </body>
    </html>
  );
}
