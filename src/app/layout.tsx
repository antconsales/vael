import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "VAEL - Un mondo che esiste senza di te",
  description: "Un universo digitale autonomo popolato da Animae che nascono, vivono, imparano e trascendono.",
  openGraph: {
    title: "VAEL",
    description: "Un mondo che esiste senza di te",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="it" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-[#0a0a0f]`}
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
