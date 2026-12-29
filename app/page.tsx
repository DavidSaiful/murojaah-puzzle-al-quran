import Link from "next/link";
import ayatData from "@/data/ayat.json";
import UserProfileBar from "@/components/UserProfileBar";
import StorageStatusBadge from "@/components/StorageStatusBadge";
import { formatSurahLabel, sortSurahsByMushaf } from "@/lib/surahOrder";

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

interface SurahTheme {
  icon: string;
  label: string;
}

const SURAH_THEMES: Record<string, SurahTheme> = {
  "Al-Fatihah": { icon: "📖", label: "Pembukaan" },
  "Al-Ikhlas": { icon: "☝️", label: "Tauhid" },
  "Al-Falaq": { icon: "🌅", label: "Waktu Fajar" },
  "An-Nas": { icon: "🛡️", label: "Perlindungan" },
  "Al-Kautsar": { icon: "💧", label: "Telaga Surga" },
  "Al-Fil": { icon: "🐘", label: "Pasukan Gajah" },
  Quraisy: { icon: "🐪", label: "Kafilah Dagang" },
  "Al-Maun": { icon: "🤲", label: "Kepedulian" },
  "Al-Kafirun": { icon: "🕊️", label: "Ketegasan Iman" },
  "An-Nasr": { icon: "🚩", label: "Kemenangan" },
  "Al-Masad": { icon: "🪢", label: "Sabut Tali" },
  "An-Naba'": { icon: "📣", label: "Berita Besar" },
  "An-Nazi'at": { icon: "✨", label: "Malaikat Pencabut" },
  "'Abasa": { icon: "🙂", label: "Bermuka Masam" },
  "At-Takwir": { icon: "☀️", label: "Menggulung" },
  "Al-Infitar": { icon: "🌌", label: "Terbelah" },
  "Al-Mutaffifin": { icon: "⚖️", label: "Timbangan" },
  "Al-Insyiqaq": { icon: "🌠", label: "Langit Terbelah" },
  "Al-Buruj": { icon: "🌌", label: "Gugusan Bintang" },
  "At-Tariq": { icon: "⭐", label: "Bintang Malam" },
  "Al-A'la": { icon: "🌟", label: "Yang Maha Tinggi" },
  "Al-Gasyiyah": { icon: "☁️", label: "Hari Pembalasan" },
  "Al-Fajr": { icon: "🌄", label: "Fajar" },
  "Al-Balad": { icon: "🕌", label: "Negeri Makkah" },
  "Asy-Syams": { icon: "🌞", label: "Matahari" },
  "Al-Lail": { icon: "🌙", label: "Malam" },
  "Ad-Duha": { icon: "🌤️", label: "Waktu Duha" },
  "Al-Insyirah": { icon: "💚", label: "Kelapangan Hati" },
  "At-Tin": { icon: "🫒", label: "Buah Tin" },
  "Al-'Alaq": { icon: "✒️", label: "Pena & Ilmu" },
  "Al-Qadr": { icon: "✨", label: "Lailatul Qadr" },
  "Al-Bayyinah": { icon: "📜", label: "Bukti Nyata" },
  "Az-Zalzalah": { icon: "🌍", label: "Guncangan Bumi" },
  "Al-'Adiyat": { icon: "🐎", label: "Kuda Perang" },
  "Al-Qari'ah": { icon: "⚡", label: "Hari Kiamat" },
  "At-Takasur": { icon: "🪙", label: "Bermegah-megahan" },
  "Al-'Asr": { icon: "⏳", label: "Waktu" },
  "Al-Humazah": { icon: "💬", label: "Pengumpat" },
};

const DEFAULT_THEME: SurahTheme = { icon: "📖", label: "Surah" };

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

  const daftarSurah = sortSurahsByMushaf(Array.from(surahMap.values()));

  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 p-6 text-white shadow-md sm:p-8">
        <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-50">
          Belajar Mandiri dengan Koreksi Otomatis
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
          Ruang Latihan Ibadah Digital
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-emerald-50/90 sm:text-base">
          Al-Quran, Sholat, dan Manasik Haji Interaktif. Pilih materi latihan di
          bawah ini untuk berlatih hafalan, tilawah, bacaan sholat, dan doa
          manasik secara mandiri.
        </p>
      </section>

      <StorageStatusBadge />
      <UserProfileBar />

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

      <section className="rounded-2xl border border-teal-200 bg-gradient-to-r from-teal-50 via-white to-emerald-50 p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                Manasik Haji
              </span>
              <span className="text-xs font-medium text-emerald-700">
                12 Doa Berurutan &amp; Pengulangan
              </span>
            </div>
            <h2 className="text-lg font-bold text-stone-900 sm:text-xl">
              Latihan Doa Manasik Haji
            </h2>
            <p className="max-w-2xl text-sm text-stone-600">
              Pelajari doa ihram, talbiyah, tawaf, sa&apos;i, wukuf, hingga
              tahallul lengkap dengan teks Arab, latin, arti, audio, serta kuis.
            </p>
          </div>

          <Link
            href="/manasik-haji"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-2"
          >
            <span>Mulai Manasik Haji</span>
            <span aria-hidden="true">&rarr;</span>
          </Link>
        </div>
      </section>

      <section className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-teal-50 p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                Bonus
              </span>
              <span className="text-xs font-medium text-teal-700">
                Sholawat, Nasyid &amp; Religi
              </span>
            </div>
            <h2 className="text-lg font-bold text-stone-900 sm:text-xl">
              Bonus: Lagu Islami
            </h2>
            <p className="max-w-2xl text-sm text-stone-600">
              Dengarkan kumpulan lagu islami, sholawat, dan nasyid pilihan
              lengkap dengan lirik, kontrol kecepatan, dan pengulangan.
            </p>
          </div>

          <Link
            href="/bonus"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2"
          >
            <span>Buka Lagu Islami</span>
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
          {daftarSurah.map((surah) => {
            const theme = SURAH_THEMES[surah.nama] ?? DEFAULT_THEME;

            return (
              <article
                key={surah.nama}
                className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 shadow-sm transition hover:border-emerald-300 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-600 to-teal-700 text-sm font-bold text-white shadow-sm ring-4 ring-emerald-50"
                      >
                        {surah.nomorSurat}
                      </span>
                      <span className="inline-flex items-center gap-1.5 truncate rounded-full border border-emerald-100 bg-emerald-50/80 px-2.5 py-1 text-xs font-medium text-emerald-800">
                        <span aria-hidden="true">{theme.icon}</span>
                        <span className="truncate">{theme.label}</span>
                      </span>
                    </div>

                    <span className="shrink-0 rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600">
                      {surah.jumlahAyat} Ayat
                    </span>
                  </div>

                  <h3 className="mt-4 text-lg font-bold text-stone-900">
                    {formatSurahLabel(surah.nama)}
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
            );
          })}
        </div>
      </section>
    </div>
  );
}
