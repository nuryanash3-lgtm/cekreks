import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Script from "next/script";
import { launchFontVariables } from "@/lib/launch-fonts";
import AppToastContainer from "@/components/ui/AppToastContainer";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Cekreks.id - Layanan Fotografi Profesional",
  description: "Layanan dokumentasi foto & video pernikahan, graduation, event dan photobooth.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} ${launchFontVariables} h-full antialiased`}
    >
      <head>
        {/* Google tag (gtag.js) */}
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-Z3J2KX5VE3"
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-Z3J2KX5VE3');
          `}
        </Script>
      </head>
      <body className="min-h-full flex flex-col bg-[#070312] text-white relative">
        {children}
        <AppToastContainer />
      </body>
    </html>
  );
}