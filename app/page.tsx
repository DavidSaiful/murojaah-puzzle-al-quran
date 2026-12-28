import Link from "next/link";
import ayatData from "@/data/ayat.json";

interface AyatEntry {
  surah: string;
  nomorAyat: number;
  teksArab: string;
  teksLatin: string;
  arti: string;
  potonganKata: string[];
}

interface SurahSummary {
  nama: string;
  slug: string;
  jumlahAyat: number;
  contohArab: string;
}

export default function DashboardPage() {
  const entries = ayatData as AyatEntry[];

  const surahMap = new Map<string, SurahSummary>();
  for (const item of entries) {
    const existing = surahMap.get(item.surah);
    if (existing) {
      existing.jumlahAyat += 1;
    } else {
      surahMap.set(item.surah, {
        nama: item.surah,
        slug: encodeURIComponent(item.surah.toLowerCase()),
        jumlahAyat: 1,
        contohArab: item.teksArab,
      });
    }
  }

  const daftarSurah = Array.from(surahMap.values());

  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 p-6 text-white shadow-md sm:p-8">
        <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-50">
          Latihan Hafalan
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
          Murojaah Puzzle Al-Quran
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-emerald-50/90 sm:text-base">
          Pilih surah pendek di bawah ini untuk memulai tantangan Susun Kata.
          Susun potongan kata bahasa Arab hingga membentuk ayat yang benar.
        </p>
      </section>

      <section className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-teal-50 p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                Fitur Baru
              </span>
              <span className="text-xs font-medium text-teal-700">
                11 Rukun &amp; Bacaan Sholat
              </span>
            </div>
            <h2 className="text-lg font-bold text-stone-900 sm:text-xl">
              Latihan Sholat Interaktif
            </h2>
            <p className="max-w-2xl text-sm text-stone-600">
              Pelajari urutan gerakan dan bacaan sholat lengkap dengan teks Arab,
              latin, arti, audio, mode latihan mandiri, serta kuis gerakan.
            </p>
          </div>

          <Link
            href="/sholat"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2"
          >
            <span>Mulai Latihan Sholat</span>
            <span aria-hidden="true">&rarr;</span>
          </Link>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-stone-800">
            Daftar Surah ({daftarSurah.length})
          </h2>
          <span className="text-xs font-medium text-stone-500">
            Benar +10 poin &bull; Salah -5 poin
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {daftarSurah.map((surah, idx) => (
            <article
              key={surah.nama}
              className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 shadow-sm transition hover:border-emerald-300 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-xs font-bold text-emerald-700">
                    {idx + 1}
                  </span>
                  <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600">
                    {surah.jumlahAyat} Ayat
                  </span>
                </div>

                <h3 className="mt-4 text-lg font-bold text-stone-900">
                  Surah {surah.nama}
                </h3>
                <p
                  dir="rtl"
                  className="mt-2 line-clamp-1 font-arabic text-xl leading-relaxed text-emerald-800"
                >
                  {surah.contohArab}
                </p>
              </div>

              <div className="mt-5 pt-4 border-t border-stone-100">
                <Link
                  href={`/play/${surah.slug}`}
                  className="inline-flex w-full items-center justify-center rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2"
                >
                  Main
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
