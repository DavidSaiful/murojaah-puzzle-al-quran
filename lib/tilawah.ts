export interface RecitationEvaluation {
  scorePercent: number;
  feedback: string;
  missedWords: string[];
  disclaimer: string;
}

export interface TilawahHistoryItem {
  surah: string;
  nomorAyat: number;
  mode: "arab" | "latin";
  scorePercent: number;
  feedback: string;
  timestamp: string;
}

const TILAWAH_HISTORY_KEY = "tilawah_history";

export function normalizeArabic(text: string): string {
  return text
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/[،؛؟.!?"'()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeLatin(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`\-.,!?"“”():;]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function evaluateRecitation(
  spokenText: string,
  targetArab: string,
  targetLatin: string,
  mode: "arab" | "latin"
): RecitationEvaluation {
  const normalizer = mode === "arab" ? normalizeArabic : normalizeLatin;
  const rawTarget = mode === "arab" ? targetArab : targetLatin;

  const targetWords = normalizer(rawTarget).split(" ").filter(Boolean);
  const spokenWords = normalizer(spokenText).split(" ").filter(Boolean);

  if (targetWords.length === 0) {
    return {
      scorePercent: 0,
      feedback: "Perlu diulang (<50%)",
      missedWords: [],
      disclaimer:
        "Evaluasi berbasis pencocokan teks sederhana (bukan koreksi tajwid presisi tinggi).",
    };
  }

  const remainingSpoken = [...spokenWords];
  const missedWords: string[] = [];
  let matchedCount = 0;

  for (const word of targetWords) {
    const idx = remainingSpoken.indexOf(word);
    if (idx !== -1) {
      matchedCount += 1;
      remainingSpoken.splice(idx, 1);
    } else {
      missedWords.push(word);
    }
  }

  const scorePercent = Math.round((matchedCount / targetWords.length) * 100);
  let feedback = "Perlu diulang (<50%)";
  if (scorePercent >= 80) {
    feedback = "Bacaan sangat baik (>=80%)";
  } else if (scorePercent >= 50) {
    feedback = "Cukup (50-79%)";
  }

  return {
    scorePercent,
    feedback,
    missedWords,
    disclaimer:
      "Evaluasi berbasis pencocokan teks sederhana (bukan koreksi tajwid presisi tinggi).",
  };
}

export function saveTilawahHistory(item: TilawahHistoryItem): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(TILAWAH_HISTORY_KEY);
    const prev = raw ? (JSON.parse(raw) as TilawahHistoryItem[]) : [];
    const next = [item, ...prev].slice(0, 50);
    window.localStorage.setItem(TILAWAH_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}
