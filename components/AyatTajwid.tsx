"use client";

import { useEffect, useState } from "react";
import tajwidData from "@/data/tajwid.json";
import {
  segmentAyatTajwid,
  TAJWID_COLORS,
  TAJWID_LEGEND,
  TAJWID_RULE_DETAILS,
  TajwidRuleDetail,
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
  const [selectedRule, setSelectedRule] = useState<TajwidRuleDetail | null>(
    null
  );

  useEffect(() => {
    if (!selectedRule) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedRule(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedRule]);

  return (
    <>
      <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 text-left space-y-2">
        <div className="space-y-1.5">
          {TAJWID_LEGEND.map((group) => (
            <div
              key={group.label}
              className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs"
            >
              <span className="inline-flex items-center gap-1.5 font-semibold text-stone-800 shrink-0">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: group.color }}
                />
                {group.label}:
              </span>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {group.ruleNames.map((ruleName, idx) => (
                  <span key={ruleName} className="inline-flex items-center">
                    <button
                      type="button"
                      onClick={() => {
                        const detail = TAJWID_RULE_DETAILS[ruleName];
                        if (detail) setSelectedRule(detail);
                      }}
                      className="cursor-pointer text-left font-medium text-stone-700 hover:text-emerald-800 hover:underline focus:outline-none focus:underline"
                    >
                      {ruleName}
                    </button>
                    {idx < group.ruleNames.length - 1 && (
                      <span className="ml-2 text-stone-400">&bull;</span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-stone-500">
          Klik nama hukum tajwid untuk melihat penjelasan singkat (pewarnaan
          Al-Itqan Junior bersifat bantuan belajar).
        </p>
      </div>

      {selectedRule && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tajwid-modal-title"
          onClick={() => setSelectedRule(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold text-white"
                  style={{ backgroundColor: selectedRule.color }}
                >
                  Warna {selectedRule.colorLabel}
                </span>
                <h3
                  id="tajwid-modal-title"
                  className="text-lg font-bold text-stone-900"
                >
                  {selectedRule.name}
                </h3>
              </div>

              <button
                type="button"
                aria-label="Tutup dialog"
                onClick={() => setSelectedRule(null)}
                className="rounded-lg px-2 py-1 text-sm font-bold text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
              >
                ✕
              </button>
            </div>

            <p className="rounded-xl border border-stone-100 bg-stone-50 p-3.5 text-sm leading-relaxed text-stone-700">
              {selectedRule.description}
            </p>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedRule(null)}
                className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </>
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
