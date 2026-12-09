import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Splash } from "@/components/splash";
import { Fraunces, Inter } from "next/font/google";

const sans = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const display = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap", axes: ["SOFT", "opsz"], style: ["normal", "italic"] });

export const metadata: Metadata = { title: "ALL.ECOMM Time", description: "Gestão de ponto e jornada", manifest: "/manifest.webmanifest", icons: { apple: "/icons/apple-touch-icon.png" }, appleWebApp: { capable: true, title: "ALL.ECOMM", statusBarStyle: "black-translucent" } };
export const viewport: Viewport = { themeColor: "#0A0A0A", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning className={`${sans.variable} ${display.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `if(localStorage.theme==='dark'||(!localStorage.theme&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark');try{if(sessionStorage.getItem('splash'))document.documentElement.classList.add('no-splash')}catch(e){}` }} />
      </head>
      <body><Splash />{children}</body>
    </html>
  );
}
