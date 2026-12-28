"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import doaData from "@/data/doa-haji.json";
import DoaHajiCard, { type DoaHajiItem } from "@/components/DoaHajiCard";
import PlaybackSpeedControl from "@/components/PlaybackSpeedControl";
import {
  claimAudioFocus,
  getStoredPlaybackSpeed,
  type PlaybackSpeed,
  releaseAudioFocus,
  saveStoredPlaybackSpeed,
  speakWithVoiceFallback,
} from "@/lib/audioManager";

type Mode = "panduan" | "mandiri" | "kuis";
type RepeatOption = 1 | 2 | 3 | 5 | "loop";

interface QuizAnswer {
  selectedNama: string;
  isCorrect: boolean;
}

interface ManasikStats {
  latihanSelesai: number;
  kuisTerbaikBenar: number;
  kuisTotal: number;
}

const STATS_KEY = "murojaah_manasik_stats";

function buildQuizOptions(items: DoaHajiItem[], targetIndex: number): string[] {
  const target = items[targetIndex];
  const others = items
    .filter((_, idx) => idx !== targetIndex)
    .map((item) => item.nama);

  const picked: string[] = [target.nama];
  let offset = (targetIndex * 3 + 1) % others.length;
  while (picked.length < 4 && picked.length < items.length) {
    const candidate = others[offset];
    if (!picked.includes(candidate)) {
      picked.push(candidate);
    }
    offset = (offset + 2) % others.length;
  }

  return picked
    .map((nama, idx) => ({
      nama,
      sortKey: ((targetIndex + 1) * 19 + idx * 29) % 23,
    }))
    .sort((a, b) => a.sortKey - b.sortKey)
    .map((entry) => entry.nama);
}

export default function ManasikHajiPage() {
  const items = useMemo(
    () => [...(doaData as DoaHajiItem[])].sort((a, b) => a.urutan - b.urutan),
    []
  );
  const totalDoa = items.length;

  const [mode, setMode] = useState<Mode>("panduan");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [mandiriSelesai, setMandiriSelesai] = useState(false);

  // Quiz state
  const [quizAnswers, setQuizAnswers] = useState<Record<string, QuizAnswer>>(
    {}
  );
  const [quizSelesai, setQuizSelesai] = useState(false);
  const [stats, setStats] = useState<ManasikStats>({
    latihanSelesai: 0,
    kuisTerbaikBenar: 0,
    kuisTotal: totalDoa,
  });

  // Range & repeat audio player state (using speechSynthesis / audioUrl)
  const [rangeStart, setRangeStart] = useState<number>(1);
  const [rangeEnd, setRangeEnd] = useState<number>(totalDoa);
  const [repeatTarget, setRepeatTarget] = useState<RepeatOption>(1);
  const [isRangePlaying, setIsRangePlaying] = useState(false);
  const [rangeActivePos, setRangeActivePos] = useState(0);
  const [currentRepeat, setCurrentRepeat] = useState(1);
  const [rangeAudioNotice, setRangeAudioNotice] = useState<string | null>(null);
  const [rangeSpeed, setRangeSpeed] = useState<PlaybackSpeed>(() =>
    getStoredPlaybackSpeed()
  );

  const rangePlayingRef = useRef(false);
  const rangeAudioRef = useRef<HTMLAudioElement | null>(null);
  const rangeSpeechCleanupRef = useRef<(() => void) | null>(null);
  const rangeSpeedRef = useRef<PlaybackSpeed>(rangeSpeed);
  rangeSpeedRef.current = rangeSpeed;

  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.getVoices();
    }
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STATS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ManasikStats>;
        setStats({
          latihanSelesai: parsed.latihanSelesai ?? 0,
          kuisTerbaikBenar: parsed.kuisTerbaikBenar ?? 0,
          kuisTotal: parsed.kuisTotal ?? totalDoa,
        });
      }
    } catch {
      // ignore storage errors
    }
  }, [totalDoa]);

  const saveStats = (nextStats: ManasikStats) => {
    setStats(nextStats);
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(nextStats));
    } catch {
      // ignore storage errors
    }
  };

  const rangeItems = useMemo(() => {
    const lo = Math.min(rangeStart, rangeEnd);
    const hi = Math.max(rangeStart, rangeEnd);
    return items.filter((d) => d.urutan >= lo && d.urutan <= hi);
  }, [items, rangeStart, rangeEnd]);

  const stopRangePlayer = useCallback(() => {
    rangePlayingRef.current = false;
    rangeSpeechCleanupRef.current?.();
    rangeSpeechCleanupRef.current = null;
    setIsRangePlaying(false);
    setRangeActivePos(0);
    setCurrentRepeat(1);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (rangeAudioRef.current) {
      rangeAudioRef.current.pause();
      if (rangeAudioRef.current.readyState > 0) {
        rangeAudioRef.current.currentTime = 0;
      }
    }
    releaseAudioFocus(stopRangePlayer);
  }, []);

  useEffect(() => {
    return () => {
      stopRangePlayer();
    };
  }, [stopRangePlayer]);

  const speakOrPlayItem = (pos: number, loopNum: number) => {
    if (!rangePlayingRef.current) return;
    const doa = rangeItems[pos];
    if (!doa) return;

    setRangeActivePos(pos);
    setCurrentRepeat(loopNum);

    const advanceNext = () => {
      if (!rangePlayingRef.current) return;
      if (pos + 1 < rangeItems.length) {
        speakOrPlayItem(pos + 1, loopNum);
      } else if (repeatTarget === "loop" || loopNum < repeatTarget) {
        speakOrPlayItem(0, loopNum + 1);
      } else {
        setRangeAudioNotice(null);
        stopRangePlayer();
      }
    };

    const speakItem = () => {
      rangeSpeechCleanupRef.current?.();
      rangeSpeechCleanupRef.current = speakWithVoiceFallback({
        teksArab: doa.teksArab,
        teksLatin: `${doa.teksLatin}. ${doa.arti}`,
        speed: rangeSpeedRef.current,
        isCancelled: () => !rangePlayingRef.current,
        onStatus: (status) => setRangeAudioNotice(status),
        onStart: () => {},
        onEnd: advanceNext,
        onError: (msg) => {
          setRangeAudioNotice(msg);
          stopRangePlayer();
        },
      });
    };

    if (doa.audioUrl && doa.audioUrl.trim().length > 0 && rangeAudioRef.current) {
      const handleRangeAudioError = () => {
        setRangeAudioNotice(`Gagal memutar audio untuk ${doa.nama}.`);
        stopRangePlayer();
      };
      setRangeAudioNotice("Memutar...");
      rangeAudioRef.current.src = doa.audioUrl;
      rangeAudioRef.current.playbackRate = rangeSpeedRef.current;
      rangeAudioRef.current.onended = advanceNext;
      rangeAudioRef.current.onerror = handleRangeAudioError;
      rangeAudioRef.current.play().catch(handleRangeAudioError);
      return;
    }

    speakItem();
  };

  const handleStartRangePlay = () => {
    if (rangeItems.length === 0) return;
    if (isRangePlaying) {
      stopRangePlayer();
      return;
    }
    setRangeAudioNotice(null);
    claimAudioFocus(stopRangePlayer);
    rangePlayingRef.current = true;
    setIsRangePlaying(true);
    speakOrPlayItem(0, 1);
  };

  const handleSwitchMode = (nextMode: Mode) => {
    setMode(nextMode);
    setCurrentIndex(0);
    setMandiriSelesai(false);
    setQuizAnswers({});
    setQuizSelesai(false);
  };

  const currentDoa = items[currentIndex];
  const quizOptions = useMemo(
    () => buildQuizOptions(items, currentIndex),
    [items, currentIndex]
  );

  const handleAnswerQuiz = (selectedNama: string) => {
    if (!currentDoa || quizAnswers[currentDoa.id]) return;
    const isCorrect = selectedNama === currentDoa.nama;
    setQuizAnswers((prev) => ({
      ...prev,
      [currentDoa.id]: { selectedNama, isCorrect },
    }));
  };

  const handleNextMandiri = () => {
    if (currentIndex + 1 < totalDoa) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setMandiriSelesai(true);
      saveStats({
        ...stats,
        latihanSelesai: stats.latihanSelesai + 1,
      });
    }
  };

  const handleNextQuiz = () => {
    if (currentIndex + 1 < totalDoa) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setQuizSelesai(true);
      const totalBenar = Object.values(quizAnswers).filter(
        (a) => a.isCorrect
      ).length;
      saveStats({
        ...stats,
        kuisTerbaikBenar: Math.max(stats.kuisTerbaikBenar, totalBenar),
        kuisTotal: totalDoa,
      });
    }
  };

  const activeRangeDoa = rangeItems[rangeActivePos];
  const repeatLabel =
    repeatTarget === "loop" ? `${currentRepeat}/∞` : `${currentRepeat}/${repeatTarget}`;
  const quizBenarCount = Object.values(quizAnswers).filter(
    (a) => a.isCorrect
  ).length;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <audio ref={rangeAudioRef} preload="none" />

      <section className="rounded-2xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 p-6 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-50">
              Panduan &amp; Hafalan Haji
            </span>
            <h1 className="mt-2 text-2xl font-bold tracking-tight">
              Latihan Doa Manasik Haji
            </h1>
            <p className="mt-1 text-sm text-emerald-50/90">
              Pelajari {totalDoa} doa manasik haji berurutan lengkap dengan teks
              Arab, latin, arti, audio, pengulangan rentang, serta kuis doa.
            </p>
          </div>
          <Link
            href="/"
            className="rounded-xl bg-white/15 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/25"
          >
            &larr; Dashboard
          </Link>
        </div>
      </section>

      {/* Panel Pengulangan & Rentang Doa */}
      <section className="rounded-2xl border border-emerald-200 bg-white p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Pemutar &amp; Pengulangan Rentang Doa
            </p>
            <p className="text-xs text-stone-600">
              Pilih rentang doa dan jumlah pengulangan untuk didengarkan secara
              berurutan.
            </p>
          </div>
          {isRangePlaying && activeRangeDoa && (
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900">
              Doa {activeRangeDoa.urutan} dari {totalDoa} &bull; Ulangan{" "}
              {repeatLabel}
            </span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="doa-range-start"
              className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500"
            >
              Dari Doa
            </label>
            <select
              id="doa-range-start"
              value={rangeStart}
              disabled={isRangePlaying}
              onChange={(e) => setRangeStart(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-xs sm:text-sm font-semibold text-stone-800 disabled:opacity-60"
            >
              {items.map((item) => (
                <option key={item.id} value={item.urutan}>
                  {item.urutan}. {item.nama}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="doa-range-end"
              className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500"
            >
              Sampai Doa
            </label>
            <select
              id="doa-range-end"
              value={rangeEnd}
              disabled={isRangePlaying}
              onChange={(e) => setRangeEnd(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-xs sm:text-sm font-semibold text-stone-800 disabled:opacity-60"
            >
              {items.map((item) => (
                <option key={item.id} value={item.urutan}>
                  {item.urutan}. {item.nama}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="doa-repeat-count"
              className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500"
            >
              Jumlah Ulangan
            </label>
            <select
              id="doa-repeat-count"
              value={String(repeatTarget)}
              disabled={isRangePlaying}
              onChange={(e) => {
                const v = e.target.value;
                setRepeatTarget(
                  v === "loop" ? "loop" : (Number(v) as 1 | 2 | 3 | 5)
                );
              }}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-xs sm:text-sm font-semibold text-stone-800 disabled:opacity-60"
            >
              <option value="1">1x</option>
              <option value="2">2x</option>
              <option value="3">3x</option>
              <option value="5">5x</option>
              <option value="loop">Ulangi Terus</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleStartRangePlay}
              className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold text-white transition ${
                isRangePlaying
                  ? "bg-rose-600 hover:bg-rose-700"
                  : "bg-emerald-700 hover:bg-emerald-800"
              }`}
            >
              {isRangePlaying ? "■ Stop Rentang" : "▶ Putar Rentang Doa"}
            </button>
            <PlaybackSpeedControl
              speed={rangeSpeed}
              onChange={(nextSpeed) => {
                setRangeSpeed(nextSpeed);
                rangeSpeedRef.current = nextSpeed;
                saveStoredPlaybackSpeed(nextSpeed);
                if (rangeAudioRef.current) {
                  rangeAudioRef.current.playbackRate = nextSpeed;
                }
              }}
              compact
            />
          </div>

          <div className="text-xs text-stone-500">
            Latihan selesai: <strong>{stats.latihanSelesai}</strong> &bull;
            Skor kuis terbaik:{" "}
            <strong>
              {stats.kuisTerbaikBenar}/{stats.kuisTotal}
            </strong>
          </div>
        </div>

        {rangeAudioNotice && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800">
            {rangeAudioNotice}
          </p>
        )}
      </section>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "panduan", label: "Panduan Urutan" },
            { id: "mandiri", label: "Latihan Mandiri" },
            { id: "kuis", label: "Kuis Doa" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => handleSwitchMode(tab.id)}
            className={`rounded-xl border px-4 py-2 text-sm font-semibold transition ${
              mode === tab.id
                ? "border-emerald-700 bg-emerald-700 text-white shadow-sm"
                : "border-stone-200 bg-white text-stone-700 hover:bg-emerald-50 hover:text-emerald-800"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {mode === "panduan" && (
        <div className="space-y-4">
          {items.map((doa) => (
            <DoaHajiCard key={doa.id} doa={doa} totalDoa={totalDoa} />
          ))}
        </div>
      )}

      {mode === "mandiri" && (
        <div className="space-y-4">
          {mandiriSelesai ? (
            <div className="rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm space-y-4">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-xl font-bold text-emerald-700">
                ✓
              </span>
              <h2 className="text-xl font-bold text-stone-900">
                Latihan Mandiri Selesai!
              </h2>
              <p className="text-sm text-stone-600">
                Anda telah berlatih seluruh {totalDoa} doa manasik haji.
              </p>
              <button
                type="button"
                onClick={() => handleSwitchMode("mandiri")}
                className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
              >
                Ulangi Latihan
              </button>
            </div>
          ) : (
            currentDoa && (
              <>
                <DoaHajiCard doa={currentDoa} totalDoa={totalDoa} />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={currentIndex === 0}
                    onClick={() =>
                      setCurrentIndex((prev) => Math.max(0, prev - 1))
                    }
                    className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 transition hover:bg-stone-100 disabled:opacity-40"
                  >
                    &larr; Kembali
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentIndex(0)}
                    className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 transition hover:bg-stone-100"
                  >
                    Ulangi dari Awal
                  </button>
                  <button
                    type="button"
                    onClick={handleNextMandiri}
                    className="rounded-xl bg-emerald-700 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
                  >
                    {currentIndex + 1 < totalDoa
                      ? "Lanjut →"
                      : "Selesai Latihan"}
                  </button>
                </div>
              </>
            )
          )}
        </div>
      )}

      {mode === "kuis" && (
        <div className="space-y-4">
          {quizSelesai ? (
            <div className="rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm space-y-4">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-xl font-bold text-emerald-700">
                ★
              </span>
              <h2 className="text-xl font-bold text-stone-900">
                Kuis Doa Manasik Selesai!
              </h2>
              <p className="text-2xl font-extrabold text-emerald-800">
                {quizBenarCount} / {totalDoa} Benar
              </p>
              <button
                type="button"
                onClick={() => handleSwitchMode("kuis")}
                className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
              >
                Ulangi Kuis
              </button>
            </div>
          ) : (
            currentDoa && (
              <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-5">
                <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                  <span className="rounded-full bg-emerald-700 px-3 py-1 text-xs font-bold text-white">
                    Doa {currentIndex + 1} dari {totalDoa}
                  </span>
                  <span className="text-xs font-semibold text-stone-500">
                    Benar: {quizBenarCount}
                  </span>
                </div>

                <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-4 space-y-2 text-center">
                  <p
                    dir="rtl"
                    className="font-arabic text-2xl sm:text-3xl leading-loose text-emerald-950"
                  >
                    {currentDoa.teksArab}
                  </p>
                  <p className="text-sm text-stone-700">
                    &ldquo;{currentDoa.arti}&rdquo;
                  </p>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {quizOptions.map((option) => {
                    const ans = quizAnswers[currentDoa.id];
                    const isSelected = ans?.selectedNama === option;
                    const isCorrectOption = option === currentDoa.nama;

                    let style =
                      "border-stone-200 bg-white text-stone-800 hover:border-emerald-400 hover:bg-emerald-50";
                    if (ans) {
                      if (isCorrectOption) {
                        style =
                          "border-emerald-500 bg-emerald-50 text-emerald-900";
                      } else if (isSelected) {
                        style = "border-rose-400 bg-rose-50 text-rose-900";
                      } else {
                        style = "border-stone-200 bg-stone-50 text-stone-400";
                      }
                    }

                    return (
                      <button
                        key={option}
                        type="button"
                        disabled={Boolean(ans)}
                        onClick={() => handleAnswerQuiz(option)}
                        className={`rounded-xl border-2 px-4 py-3 text-left text-sm font-semibold transition ${style}`}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>

                {quizAnswers[currentDoa.id] && (
                  <div className="flex items-center justify-between pt-2">
                    <span
                      className={`text-sm font-bold ${
                        quizAnswers[currentDoa.id].isCorrect
                          ? "text-emerald-700"
                          : "text-rose-700"
                      }`}
                    >
                      {quizAnswers[currentDoa.id].isCorrect
                        ? "Jawaban Benar!"
                        : `Kurang tepat — jawaban: ${currentDoa.nama}`}
                    </span>
                    <button
                      type="button"
                      onClick={handleNextQuiz}
                      className="rounded-xl bg-emerald-700 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
                    >
                      {currentIndex + 1 < totalDoa
                        ? "Soal Berikutnya →"
                        : "Lihat Hasil →"}
                    </button>
                  </div>
                )}
              </section>
            )
          )}
        </div>
      )}
    </div>
  );
}
