import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Amiri } from "next/font/google";
import Link from "next/link";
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
  title: "Murojaah Puzzle Al-Quran",
  description:
    "Latih hafalan Al-Quran dengan menyusun potongan kata ayat secara interaktif.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${plusJakarta.variable} ${amiri.variable}`}>
      <body className="min-h-screen bg-stone-50 font-sans text-stone-900 flex flex-col">
        <header className="sticky top-0 z-20 border-b border-emerald-900/10 bg-white/90 backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
            <Link
              href="/"
              className="flex items-center gap-2.5 text-emerald-900 transition hover:opacity-85"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-lg font-bold text-white shadow-sm">
                م
              </span>
              <div>
                <p className="text-base font-bold leading-tight tracking-tight">
                  Murojaah Puzzle
                </p>
                <p className="text-xs font-medium text-emerald-700">
                  Al-Quran Susun Kata
                </p>
              </div>
            </Link>

            <nav aria-label="Navigasi utama" className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <Link
                href="/"
                className="rounded-lg px-3 py-2 text-sm font-semibold text-stone-700 transition hover:bg-emerald-50 hover:text-emerald-800"
              >
                Dashboard
              </Link>
              <Link
                href="/sambung-ayat"
                className="rounded-lg px-3 py-2 text-sm font-semibold text-stone-700 transition hover:bg-emerald-50 hover:text-emerald-800"
              >
                Sambung Ayat
              </Link>
              <Link
                href="/tilawah"
                className="rounded-lg px-3 py-2 text-sm font-semibold text-stone-700 transition hover:bg-emerald-50 hover:text-emerald-800"
              >
                Latihan Tilawah
              </Link>
              <Link
                href="/leaderboard"
                className="rounded-lg px-3 py-2 text-sm font-semibold text-stone-700 transition hover:bg-emerald-50 hover:text-emerald-800"
              >
                Leaderboard
              </Link>
            </nav>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
          {children}
        </main>

        <footer className="border-t border-stone-200 bg-white py-4 text-center text-xs text-stone-500">
          Murojaah Puzzle Al-Quran &bull; Tahap 1 (Data Statis Lokal)
        </footer>
      </body>
    </html>
  );
}
