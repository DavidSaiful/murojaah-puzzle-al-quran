export interface AyatEntry {
  surah: string;
  nomorAyat: number;
  teksArab: string;
  teksLatin: string;
  arti: string;
  audioUrl?: string;
  potonganKata: string[];
}

export interface SambungQuestion {
  ayat: AyatEntry;
  promptWords: string;
  correctContinuation: string;
  options: string[];
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function splitAyatForSambung(ayat: AyatEntry): {
  promptWords: string;
  correctContinuation: string;
} {
  const words =
    ayat.potonganKata.length > 0
      ? ayat.potonganKata
      : ayat.teksArab.trim().split(/\s+/).filter(Boolean);

  if (words.length <= 1) {
    return {
      promptWords: words[0] ?? ayat.teksArab,
      correctContinuation: ayat.teksArab,
    };
  }

  const splitIndex = Math.max(1, Math.min(3, Math.floor(words.length / 2)));
  return {
    promptWords: words.slice(0, splitIndex).join(" "),
    correctContinuation: words.slice(splitIndex).join(" "),
  };
}

export function buildSambungQuestionsForSurah(
  surahName: string,
  allEntries: AyatEntry[]
): SambungQuestion[] {
  const surahAyat = allEntries
    .filter((item) => item.surah === surahName)
    .sort((a, b) => a.nomorAyat - b.nomorAyat);

  const sameSurahPool = surahAyat.map(
    (item) => splitAyatForSambung(item).correctContinuation
  );
  const otherSurahPool = allEntries
    .filter((item) => item.surah !== surahName)
    .map((item) => splitAyatForSambung(item).correctContinuation);

  return surahAyat.map((ayat) => {
    const { promptWords, correctContinuation } = splitAyatForSambung(ayat);

    const distractorCandidates = Array.from(
      new Set([...shuffleArray(sameSurahPool), ...shuffleArray(otherSurahPool)])
    ).filter((text) => text && text !== correctContinuation);

    const distractors = distractorCandidates.slice(0, 3);
    const options = shuffleArray([correctContinuation, ...distractors]);

    return {
      ayat,
      promptWords,
      correctContinuation,
      options,
    };
  });
}

export function hitungPoinSambung({
  benar,
  salah,
}: {
  benar: number;
  salah: number;
}): number {
  const base = Math.max(0, benar * 10 - salah * 5);
  const bonusTanpaSalah = salah === 0 && benar > 0 ? 5 : 0;
  return base + bonusTanpaSalah;
}

export function hitungBintangSambung(salah: number): 1 | 2 | 3 {
  if (salah === 0) return 3;
  if (salah <= 1) return 2;
  return 1;
}
