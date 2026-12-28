import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Amiri } from "next/font/google";
import Navbar from "@/components/Navbar";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
});

const amiri = Amiri({
  subsets: ["arabic", "latin"],
  weight: ["400", "700"],
  variable: "--font-amiri",
});

export const metadata: Metadata = {
  title: "Ruang Latihan Ibadah Digital",
  description:
    "Al-Quran, Sholat, dan Manasik Haji Interaktif — Belajar mandiri dengan koreksi otomatis.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${plusJakarta.variable} ${amiri.variable}`}>
      <body className="min-h-screen bg-stone-50 font-sans text-stone-900 flex flex-col">
        <Navbar />

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
          {children}
        </main>

        <footer className="border-t border-stone-200 bg-white py-4 text-center text-xs text-stone-500">
          Ruang Latihan Ibadah Digital &bull; Al-Quran, Sholat &amp; Manasik
          Haji
        </footer>
      </body>
    </html>
  );
}
