"use client";

import tajwidData from "@/data/tajwid.json";
import {
  segmentAyatTajwid,
  TAJWID_COLORS,
  TAJWID_LEGEND,
  TajwidSegment,
} from "@/lib/tajwid";

const precomputedTajwid = tajwidData as Record<string, TajwidSegment[]>;

interface AyatTajwidProps {
  teksArab: string;
  surah?: string;
  nomorAyat?: number;
  enabled?: boolean;
  highlightBg?: boolean;
  showLegend?: boolean;
  className?: string;
}

export function TajwidLegend() {
  return (
    <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 text-left space-y-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        {TAJWID_LEGEND.map((item) => (
          <span
            key={item.label}
            title={item.rules}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-700"
          >
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: item.color }}
            />
            <span className="font-semibold">{item.label}</span>
            <span className="hidden sm:inline text-[11px] text-stone-500">
              ({item.rules.split(",")[0]})
            </span>
          </span>
        ))}
      </div>
      <p className="text-[11px] text-stone-500">
        Pewarnaan tajwid Al-Itqan Junior bersifat bantuan belajar berbasis
        aturan sederhana.
      </p>
    </div>
  );
}

export default function AyatTajwid({
  teksArab,
  surah,
  nomorAyat,
  enabled = true,
  highlightBg = false,
  showLegend = false,
  className = "",
}: AyatTajwidProps) {
  const key = surah && nomorAyat ? `${surah}::${nomorAyat}` : "";
  const segments: TajwidSegment[] = enabled
    ? (key && precomputedTajwid[key]) || segmentAyatTajwid(teksArab)
    : [{ text: teksArab, rule: null, color: null }];

  return (
    <div className="space-y-2.5">
      <p
        dir="rtl"
        style={
          enabled && highlightBg
            ? { backgroundColor: TAJWID_COLORS.KREM_BG }
            : undefined
        }
        className={`font-arabic ${
          enabled && highlightBg ? "rounded-lg px-3 py-2" : ""
        } ${className}`}
      >
        {segments.map((seg, idx) =>
          seg.color ? (
            <span
              key={idx}
              title={seg.rule ?? undefined}
              style={{ color: seg.color }}
            >
              {seg.text}
            </span>
          ) : (
            <span key={idx}>{seg.text}</span>
          )
        )}
      </p>
      {enabled && showLegend && <TajwidLegend />}
    </div>
  );
}
