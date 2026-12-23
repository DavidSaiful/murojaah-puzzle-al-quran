import fs from "fs";
import path from "path";

const DATA_PATH = path.join(process.cwd(), "data", "ayat.json");

const SURAH_NAME_OVERRIDES = {
  1: "Al-Fatihah",
  105: "Al-Fil",
  106: "Quraisy",
  107: "Al-Maun",
  108: "Al-Kautsar",
  109: "Al-Kafirun",
  110: "An-Nasr",
  111: "Al-Masad",
  112: "Al-Ikhlas",
  113: "Al-Falaq",
  114: "An-Nas",
};

function buildAudioUrl(surahNum, ayatNum, apiAudioUrl) {
  if (typeof apiAudioUrl === "string" && apiAudioUrl.startsWith("https://")) {
    return apiAudioUrl;
  }
  const s = String(surahNum).padStart(3, "0");
  const a = String(ayatNum).padStart(3, "0");
  return `https://cdn.equran.id/audio-partial/Misyari-Rasyid-Al-Afasi/${s}${a}.mp3`;
}

async function fetchSurah(nomor) {
  const res = await fetch(`https://equran.id/api/v2/surat/${nomor}`);
  if (!res.ok) {
    throw new Error(`Gagal mengambil surah ${nomor}: HTTP ${res.status}`);
  }
  const json = await res.json();
  if (!json?.data?.ayat) {
    throw new Error(`Format respons tidak valid untuk surah ${nomor}`);
  }
  return json.data;
}

async function main() {
  const existing = fs.existsSync(DATA_PATH)
    ? JSON.parse(fs.readFileSync(DATA_PATH, "utf-8"))
    : [];

  const entryMap = new Map();
  for (const item of existing) {
    const key = `${item.surah}::${item.nomorAyat}`;
    entryMap.set(key, item);
  }

  for (let nomor = 78; nomor <= 114; nomor++) {
    const surahData = await fetchSurah(nomor);
    const surahName = SURAH_NAME_OVERRIDES[nomor] ?? surahData.namaLatin;

    for (const ayat of surahData.ayat) {
      const key = `${surahName}::${ayat.nomorAyat}`;
      const prev = entryMap.get(key);

      const teksArab = (ayat.teksArab ?? prev?.teksArab ?? "").trim();
      const teksLatin = (ayat.teksLatin ?? prev?.teksLatin ?? "").trim();
      const arti = (ayat.teksIndonesia ?? prev?.arti ?? "").trim();
      const audioUrl = buildAudioUrl(
        nomor,
        ayat.nomorAyat,
        ayat.audio?.["05"] ?? prev?.audioUrl
      );
      const potonganKata =
        prev?.potonganKata?.length > 0
          ? prev.potonganKata
          : teksArab.split(/\s+/).filter(Boolean);

      entryMap.set(key, {
        surah: surahName,
        nomorAyat: Number(ayat.nomorAyat),
        teksArab,
        teksLatin,
        arti,
        potonganKata,
        audioUrl,
      });
    }
  }

  const merged = Array.from(entryMap.values());
  fs.writeFileSync(DATA_PATH, JSON.stringify(merged, null, 2) + "\n", "utf-8");

  const surahCount = new Set(merged.map((x) => x.surah)).size;
  console.log(
    `Selesai: ${merged.length} ayat dari ${surahCount} surah tersimpan ke data/ayat.json`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
