"use client";

import { useEffect, useState } from "react";
import tajwidData from "@/data/tajwid.json";
import {
  segmentAyatTajwid,
  TAJWID_COLORS,
  TAJWID_LEGEND,
  TAJWID_RULE_DETAILS,
  TajwidLegendItem,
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
  const [selectedColorGroup, setSelectedColorGroup] =
    useState<TajwidLegendItem | null>(null);
  const [selectedRule, setSelectedRule] = useState<TajwidRuleDetail | null>(
    null
  );

  const closeModal = () => {
    setSelectedColorGroup(null);
    setSelectedRule(null);
  };

  useEffect(() => {
    if (!selectedColorGroup) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeModal();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedColorGroup]);

  return (
    <>
      <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 text-left space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {TAJWID_LEGEND.map((group) => (
            <button
              key={group.label}
              type="button"
              onClick={() => {
                setSelectedColorGroup(group);
                setSelectedRule(null);
              }}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 shadow-sm transition hover:border-emerald-400 hover:bg-emerald-50/50 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <span
                className="h-3.5 w-3.5 shrink-0 rounded"
                style={{ backgroundColor: group.color }}
              />
              <span>{group.label}</span>
            </button>
          ))}
        </div>
        <p className="text-[11px] text-stone-500">
          Klik kotak warna untuk melihat daftar hukum tajwid &amp; artinya
          (bantuan belajar Al-Itqan Junior).
        </p>
      </div>

      {selectedColorGroup && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tajwid-modal-title"
          onClick={closeModal}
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
                  style={{ backgroundColor: selectedColorGroup.color }}
                >
                  Warna {selectedColorGroup.label}
                </span>
                <h3
                  id="tajwid-modal-title"
                  className="text-base sm:text-lg font-bold text-stone-900"
                >
                  Daftar Hukum Tajwid
                </h3>
              </div>

              <button
                type="button"
                aria-label="Tutup dialog"
                onClick={closeModal}
                className="rounded-lg px-2 py-1 text-sm font-bold text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {selectedColorGroup.ruleNames.map((ruleName) => {
                const isSelected = selectedRule?.name === ruleName;
                return (
                  <button
                    key={ruleName}
                    type="button"
                    onClick={() => {
                      const detail = TAJWID_RULE_DETAILS[ruleName];
                      if (detail) setSelectedRule(detail);
                    }}
                    className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs sm:text-sm font-semibold transition ${
                      isSelected
                        ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                        : "border-stone-200 bg-stone-50 text-stone-700 hover:border-emerald-300 hover:bg-emerald-50/40"
                    }`}
                  >
                    {ruleName}
                  </button>
                );
              })}
            </div>

            {selectedRule ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  {selectedRule.name}
                </p>
                <p className="text-sm leading-relaxed text-stone-800">
                  {selectedRule.description}
                </p>
              </div>
            ) : (
              <p className="rounded-xl border border-stone-100 bg-stone-50 p-3 text-xs text-stone-500">
                Klik salah satu nama hukum tajwid di atas untuk melihat arti
                singkatnya.
              </p>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={closeModal}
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
