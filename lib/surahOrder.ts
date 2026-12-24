export const SURAH_MUSHAF_NUMBER: Record<string, number> = {
  "Al-Fatihah": 1,
  "An-Naba'": 78,
  "An-Nazi'at": 79,
  "'Abasa": 80,
  "At-Takwir": 81,
  "Al-Infitar": 82,
  "Al-Mutaffifin": 83,
  "Al-Insyiqaq": 84,
  "Al-Buruj": 85,
  "At-Tariq": 86,
  "Al-A'la": 87,
  "Al-Gasyiyah": 88,
  "Al-Fajr": 89,
  "Al-Balad": 90,
  "Asy-Syams": 91,
  "Al-Lail": 92,
  "Ad-Duha": 93,
  "Al-Insyirah": 94,
  "At-Tin": 95,
  "Al-'Alaq": 96,
  "Al-Qadr": 97,
  "Al-Bayyinah": 98,
  "Az-Zalzalah": 99,
  "Al-'Adiyat": 100,
  "Al-Qari'ah": 101,
  "At-Takasur": 102,
  "Al-'Asr": 103,
  "Al-Humazah": 104,
  "Al-Fil": 105,
  Quraisy: 106,
  "Al-Maun": 107,
  "Al-Kautsar": 108,
  "Al-Kafirun": 109,
  "An-Nasr": 110,
  "Al-Masad": 111,
  "Al-Ikhlas": 112,
  "Al-Falaq": 113,
  "An-Nas": 114,
};

export function getSurahMushafNumber(surahName: string): number {
  return SURAH_MUSHAF_NUMBER[surahName] ?? 999;
}

export function formatSurahLabel(surahName: string): string {
  const num = getSurahMushafNumber(surahName);
  const displayName =
    surahName === "Al-Fatihah" ? "Al-Fatihah (Pembukaan)" : surahName;
  return num < 999 ? `${num}. ${displayName}` : displayName;
}

export function sortSurahsByMushaf<T extends { nama: string }>(
  items: T[]
): Array<T & { nomorSurat: number }> {
  return items
    .map((item) => ({
      ...item,
      nomorSurat: getSurahMushafNumber(item.nama),
    }))
    .sort((a, b) => a.nomorSurat - b.nomorSurat);
}
