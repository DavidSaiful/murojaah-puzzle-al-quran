"use client";

import { useEffect, useRef, useState } from "react";
import ayatData from "@/data/ayat.json";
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

interface AyatRefEntry {
  surah: string;
  nomorAyat: number;
  audioUrl?: string;
}

const precomputedTajwid = tajwidData as Record<string, TajwidSegment[]>;
const audioUrlLookup = new Map<string, string>(
  (ayatData as AyatRefEntry[])
    .filter((a) => Boolean(a.audioUrl))
    .map((a) => [`${a.surah}::${a.nomorAyat}`, a.audioUrl as string])
);

function getExampleAudioUrl(rule: TajwidRuleDetail): string | undefined {
  return audioUrlLookup.get(`${rule.exampleSurah}::${rule.exampleAyat}`);
}

interface RuleDetailBoxProps {
  rule: TajwidRuleDetail;
  onClose: () => void;
  onRecordNow?: () => void;
}

function RuleDetailBox({ rule, onClose, onRecordNow }: RuleDetailBoxProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlayingExample, setIsPlayingExample] = useState(false);
  const [hasPlayedExample, setHasPlayedExample] = useState(false);
  const exampleAudioUrl = getExampleAudioUrl(rule);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlayingExample(false);
    setHasPlayedExample(false);
  }, [rule.name]);

  const handleToggleExample = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      try {
        await audio.play();
        setHasPlayedExample(true);
      } catch {
        setIsPlayingExample(false);
      }
    } else {
      audio.pause();
    }
  };

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
          {rule.name}
        </p>
        <p className="text-sm leading-relaxed text-stone-800">
          {rule.description}
        </p>

        <div className="rounded-lg border border-stone-200 bg-white p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              Contoh ({rule.exampleSurah} Ayat {rule.exampleAyat})
            </span>

            {exampleAudioUrl && (
              <>
                <audio
                  ref={audioRef}
                  src={exampleAudioUrl}
                  preload="none"
                  onPlay={() => setIsPlayingExample(true)}
                  onPause={() => setIsPlayingExample(false)}
                  onEnded={() => setIsPlayingExample(false)}
                />
                <button
                  type="button"
                  onClick={handleToggleExample}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
                >
                  <span>{isPlayingExample ? "❚❚" : "▶"}</span>
                  <span>
                    {isPlayingExample ? "Jeda Contoh" : "Putar Contoh"}
                  </span>
                </button>
              </>
            )}
          </div>
          <p
            dir="rtl"
            className="font-arabic text-2xl leading-loose text-right"
            style={{ color: rule.color }}
          >
            {rule.exampleText}
          </p>
        </div>
      </div>

      <div
        className={`rounded-xl border p-3.5 space-y-2.5 transition ${
          hasPlayedExample
            ? "border-sky-300 bg-sky-50"
            : "border-amber-200 bg-amber-50/70"
        }`}
      >
        <p className="text-xs font-semibold text-stone-800">
          Sudah dengar contohnya? Sekarang rekam bacaanmu untuk dikoreksi
          pengucapannya.
        </p>
        {onRecordNow && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onRecordNow();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800"
          >
            <span>🎙️</span>
            <span>Rekam Sekarang</span>
          </button>
        )}
      </div>
    </div>
  );
}

interface TajwidLegendProps {
  onRecordNow?: () => void;
}

export function TajwidLegend({ onRecordNow }: TajwidLegendProps) {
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
          Klik warna tajwid pada ayat atau kotak warna di atas untuk melihat
          penjelasan, contoh audio, dan ajakan rekam.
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
            className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 shadow-xl space-y-4"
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
              <RuleDetailBox
                rule={selectedRule}
                onClose={closeModal}
                onRecordNow={onRecordNow}
              />
            ) : (
              <p className="rounded-xl border border-stone-100 bg-stone-50 p-3 text-xs text-stone-500">
                Klik salah satu nama hukum tajwid di atas untuk melihat arti,
                contoh bacaan, dan tombol putar audio.
              </p>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={closeModal}
                className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 transition hover:bg-stone-100"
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

interface AyatTajwidProps {
  teksArab: string;
  surah?: string;
  nomorAyat?: number;
  enabled?: boolean;
  highlightBg?: boolean;
  showLegend?: boolean;
  onRecordNow?: () => void;
  className?: string;
}

export default function AyatTajwid({
  teksArab,
  surah,
  nomorAyat,
  enabled = true,
  highlightBg = false,
  showLegend = false,
  onRecordNow,
  className = "",
}: AyatTajwidProps) {
  const [clickedRule, setClickedRule] = useState<TajwidRuleDetail | null>(null);

  useEffect(() => {
    if (!clickedRule) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setClickedRule(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [clickedRule]);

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
          seg.color && seg.rule ? (
            <span
              key={idx}
              role="button"
              tabIndex={0}
              title={`${seg.rule} — klik untuk contoh`}
              onClick={() => {
                const detail =
                  TAJWID_RULE_DETAILS[seg.rule as string] ??
                  TAJWID_RULE_DETAILS["Mad Lazim Muthaqqal Kilmi"];
                if (detail) setClickedRule(detail);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  const detail = TAJWID_RULE_DETAILS[seg.rule as string];
                  if (detail) setClickedRule(detail);
                }
              }}
              style={{
                color: seg.color,
                backgroundColor: `${seg.color}1f`,
              }}
              className="cursor-pointer rounded px-0.5 font-bold underline decoration-2 underline-offset-4 transition hover:opacity-80"
            >
              {seg.text}
            </span>
          ) : (
            <span key={idx}>{seg.text}</span>
          )
        )}
      </p>

      {enabled && showLegend && <TajwidLegend onRecordNow={onRecordNow} />}

      {clickedRule && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="segment-modal-title"
          onClick={() => setClickedRule(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 text-left shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold text-white"
                  style={{ backgroundColor: clickedRule.color }}
                >
                  Warna {clickedRule.colorLabel}
                </span>
                <h3
                  id="segment-modal-title"
                  className="text-base sm:text-lg font-bold text-stone-900"
                >
                  {clickedRule.name}
                </h3>
              </div>

              <button
                type="button"
                aria-label="Tutup dialog"
                onClick={() => setClickedRule(null)}
                className="rounded-lg px-2 py-1 text-sm font-bold text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
              >
                ✕
              </button>
            </div>

            <RuleDetailBox
              rule={clickedRule}
              onClose={() => setClickedRule(null)}
              onRecordNow={onRecordNow}
            />

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setClickedRule(null)}
                className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 transition hover:bg-stone-100"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
