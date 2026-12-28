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
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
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

            <nav
              aria-label="Navigasi utama"
              className="flex flex-wrap items-center gap-2"
            >
              <div className="flex items-center gap-1">
                <Link
                  href="/"
                  className="rounded-lg px-3.5 py-2 text-sm font-semibold text-stone-700 transition hover:bg-emerald-50 hover:text-emerald-800"
                >
                  Dashboard
                </Link>
                <Link
                  href="/leaderboard"
                  className="rounded-lg px-3.5 py-2 text-sm font-semibold text-stone-700 transition hover:bg-emerald-50 hover:text-emerald-800"
                >
                  Leaderboard
                </Link>
              </div>

              <span
                className="hidden h-5 w-px bg-stone-200 sm:inline-block"
                aria-hidden="true"
              />

              <div className="flex items-center gap-1">
                <Link
                  href="/sholat"
                  title="Latihan Sholat: Panduan urutan rukun, bacaan Arab, latin, arti, audio & kuis gerakan"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3.5 py-2 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 hover:text-emerald-900"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4 text-emerald-700"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 3a3 3 0 0 0-3 3v2H6l-2 4v8h16v-8l-2-4h-3V6a3 3 0 0 0-3-3z" />
                    <path d="M9 20v-5a3 3 0 0 1 6 0v5" />
                  </svg>
                  <span>Latihan Sholat</span>
                </Link>
              </div>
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
