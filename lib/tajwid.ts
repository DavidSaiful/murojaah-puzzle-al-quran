export interface TajwidSegment {
  text: string;
  rule: string | null;
  color: string | null;
}

export interface TajwidLegendItem {
  label: string;
  color: string;
  rules: string;
}

export const TAJWID_COLORS = {
  MERAH: "#dc2626",
  HIJAU: "#16a34a",
  BIRU_CYAN: "#0891b2",
  BIRU_PEKAT: "#1e3a8a",
  MAGENTA: "#db2777",
  KREM_BG: "#fef3c7",
} as const;

export const TAJWID_LEGEND: TajwidLegendItem[] = [
  {
    label: "Merah",
    color: TAJWID_COLORS.MERAH,
    rules: "Idgham Bilaghunnah, Mutajanisain, Mutaqaribain, Mutamatsilain",
  },
  {
    label: "Hijau",
    color: TAJWID_COLORS.HIJAU,
    rules: "Mad Jaiz Munfasil, Mad Silah Thawilah, Ikhfa' Haqiqi, Ikhfa' Syafawi",
  },
  {
    label: "Biru Cyan",
    color: TAJWID_COLORS.BIRU_CYAN,
    rules: "Mad Wajib Muttasil, Iqlab",
  },
  {
    label: "Biru Pekat",
    color: TAJWID_COLORS.BIRU_PEKAT,
    rules: "Qalqalah",
  },
  {
    label: "Magenta",
    color: TAJWID_COLORS.MAGENTA,
    rules: "Gunnah, Idgham Bighunnah, Idgham Mimi, Mad Lazim/Farq",
  },
];

const ARABIC_MARK_RE = /^[\u064B-\u065F\u0670\u06D6-\u06ED]$/;
const SHADDAH = "\u0651";
const SUKUN = "\u0652";
const TANWIN_MARKS = new Set(["\u064B", "\u064C", "\u064D"]);
const HAMZAH_LETTERS = new Set(["ء", "أ", "إ", "ؤ", "ئ"]);
const QALQALAH_LETTERS = new Set(["ق", "ط", "ب", "ج", "د"]);
const IDGHAM_BIGHUNNAH_LETTERS = new Set(["ي", "ن", "م", "و"]);
const IDGHAM_BILAGHUNNAH_LETTERS = new Set(["ل", "ر"]);
const IKHFA_LETTERS = new Set([
  "ت",
  "ث",
  "ج",
  "د",
  "ذ",
  "ز",
  "س",
  "ش",
  "ص",
  "ض",
  "ط",
  "ظ",
  "ف",
  "ق",
  "ك",
]);

interface Grapheme {
  raw: string;
  base: string;
  marks: string;
}

function splitGraphemes(text: string): Grapheme[] {
  const result: Grapheme[] = [];
  for (const ch of text) {
    if (ARABIC_MARK_RE.test(ch) && result.length > 0) {
      result[result.length - 1].raw += ch;
      result[result.length - 1].marks += ch;
    } else {
      result.push({ raw: ch, base: ch, marks: "" });
    }
  }
  return result;
}

function findNextLetter(
  graphemes: Grapheme[],
  startIndex: number
): { index: number; crossedSpace: boolean } | null {
  let crossedSpace = false;
  for (let i = startIndex + 1; i < graphemes.length; i++) {
    const base = graphemes[i].base;
    if (/\s/.test(base)) {
      crossedSpace = true;
      continue;
    }
    if (/[\u0621-\u064A\u0671]/.test(base)) {
      return { index: i, crossedSpace };
    }
  }
  return null;
}

function hasTanwin(marks: string): boolean {
  for (const ch of marks) {
    if (TANWIN_MARKS.has(ch)) return true;
  }
  return false;
}

export function segmentAyatTajwid(teksArab: string): TajwidSegment[] {
  const graphemes = splitGraphemes(teksArab);
  const rules: Array<{ rule: string | null; color: string | null }> =
    graphemes.map(() => ({ rule: null, color: null }));

  for (let i = 0; i < graphemes.length; i++) {
    const g = graphemes[i];
    const nextInfo = findNextLetter(graphemes, i);
    const nextG = nextInfo ? graphemes[nextInfo.index] : null;

    // 1. Gunnah: Nun/Mim with Shaddah
    if ((g.base === "ن" || g.base === "م") && g.marks.includes(SHADDAH)) {
      rules[i] = { rule: "Gunnah", color: TAJWID_COLORS.MAGENTA };
      continue;
    }

    // 2. Nun Sukun or Tanwin rules
    const isNunSukun =
      g.base === "ن" && (g.marks.includes(SUKUN) || g.marks === "");
    const isTanwin = hasTanwin(g.marks);

    if ((isNunSukun || isTanwin) && nextG) {
      if (IDGHAM_BIGHUNNAH_LETTERS.has(nextG.base)) {
        rules[i] = { rule: "Idgham Bighunnah", color: TAJWID_COLORS.MAGENTA };
        continue;
      }
      if (IDGHAM_BILAGHUNNAH_LETTERS.has(nextG.base)) {
        rules[i] = { rule: "Idgham Bilaghunnah", color: TAJWID_COLORS.MERAH };
        continue;
      }
      if (nextG.base === "ب") {
        rules[i] = { rule: "Iqlab", color: TAJWID_COLORS.BIRU_CYAN };
        continue;
      }
      if (IKHFA_LETTERS.has(nextG.base)) {
        rules[i] = { rule: "Ikhfa' Haqiqi", color: TAJWID_COLORS.HIJAU };
        continue;
      }
    }

    // 3. Mim Sukun rules
    const isMimSukun =
      g.base === "م" && (g.marks.includes(SUKUN) || g.marks === "");
    if (isMimSukun && nextG) {
      if (nextG.base === "م") {
        rules[i] = { rule: "Idgham Mimi", color: TAJWID_COLORS.MAGENTA };
        continue;
      }
      if (nextG.base === "ب") {
        rules[i] = { rule: "Ikhfa' Syafawi", color: TAJWID_COLORS.HIJAU };
        continue;
      }
    }

    // 4. Mad rules (Maddah \u0653 or Dagger Alif \u0670 or Alif/Waw/Ya before Hamzah/Shaddah)
    const isMadLetter =
      g.marks.includes("\u0653") ||
      g.marks.includes("\u0670") ||
      ((g.base === "ا" || g.base === "و" || g.base === "ي") &&
        g.marks === "");

    if (isMadLetter && nextG) {
      if (nextG.marks.includes(SHADDAH)) {
        rules[i] = { rule: "Mad Lazim", color: TAJWID_COLORS.MAGENTA };
        continue;
      }
      if (HAMZAH_LETTERS.has(nextG.base)) {
        if (nextInfo && !nextInfo.crossedSpace) {
          rules[i] = {
            rule: "Mad Wajib Muttasil",
            color: TAJWID_COLORS.BIRU_CYAN,
          };
        } else {
          rules[i] = {
            rule: "Mad Jaiz Munfasil",
            color: TAJWID_COLORS.HIJAU,
          };
        }
        continue;
      }
    }

    // 5. Qalqalah: Qaf, Tha, Ba, Jim, Dal with Sukun or at end of ayat
    if (
      QALQALAH_LETTERS.has(g.base) &&
      (g.marks.includes(SUKUN) || !nextInfo)
    ) {
      rules[i] = { rule: "Qalqalah", color: TAJWID_COLORS.BIRU_PEKAT };
    }
  }

  // Merge adjacent graphemes with identical rule & color
  const segments: TajwidSegment[] = [];
  for (let i = 0; i < graphemes.length; i++) {
    const text = graphemes[i].raw;
    const { rule, color } = rules[i];
    const last = segments[segments.length - 1];
    if (last && last.rule === rule && last.color === color) {
      last.text += text;
    } else {
      segments.push({ text, rule, color });
    }
  }

  return segments;
}
