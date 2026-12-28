"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ayatData from "@/data/ayat.json";
import PlaybackSpeedControl from "@/components/PlaybackSpeedControl";
import {
  claimAudioFocus,
  getStoredPlaybackSpeed,
  type PlaybackSpeed,
  releaseAudioFocus,
  saveStoredPlaybackSpeed,
} from "@/lib/audioManager";
import {
  formatSurahLabel,
  getSurahMushafNumber,
  sortSurahsByMushaf,
} from "@/lib/surahOrder";

export interface SurahPlayerAyat {
  surah?: string;
  nomorAyat: number;
  audioUrl?: string;
}

interface FullAyatEntry {
  surah: string;
  nomorAyat: number;
  audioUrl?: string;
}

interface SurahPlayerProps {
  surahName: string;
  ayatList: SurahPlayerAyat[];
  externalStopSignal?: number;
  onPlayStart?: () => void;
}

type RepeatOption = 1 | 2 | 3 | 5 | "loop";
type AyatRepeatOption = 1 | 2 | 3 | 5;

export default function SurahPlayer({
  surahName,
  ayatList,
  externalStopSignal = 0,
  onPlayStart,
}: SurahPlayerProps) {
  const allEntries = ayatData as FullAyatEntry[];

  const availableSurahs = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of allEntries) {
      map.set(item.surah, (map.get(item.surah) ?? 0) + 1);
    }
    return sortSurahsByMushaf(
      Array.from(map.entries()).map(([nama, jumlahAyat]) => ({
        nama,
        jumlahAyat,
      }))
    );
  }, [allEntries]);

  const juz30Surahs = useMemo(
    () => availableSurahs.filter((s) => s.nomorSurat >= 78 && s.nomorSurat <= 114),
    [availableSurahs]
  );

  const getInitialSurahInput = (nama: string) => {
    const num = getSurahMushafNumber(nama);
    return num < 999 ? String(num) : nama;
  };

  const [fromSurah, setFromSurah] = useState<string>(surahName);
  const [toSurah, setToSurah] = useState<string>(surahName);
  const [fromSurahInput, setFromSurahInput] = useState<string>(() =>
    getInitialSurahInput(surahName)
  );
  const [toSurahInput, setToSurahInput] = useState<string>(() =>
    getInitialSurahInput(surahName)
  );
  const [ayatStart, setAyatStart] = useState<number>(1);
  const [ayatEnd, setAyatEnd] = useState<number>(ayatList.length || 1);
  const [ayatStartInput, setAyatStartInput] = useState<string>("1");
  const [ayatEndInput, setAyatEndInput] = useState<string>(
    String(ayatList.length || 1)
  );
  const [ayatRepeatTarget, setAyatRepeatTarget] =
    useState<AyatRepeatOption>(1);
  const [currentAyatRepeat, setCurrentAyatRepeat] = useState<number>(1);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(() =>
    getStoredPlaybackSpeed()
  );

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [repeatEnabled, setRepeatEnabled] = useState(true);
  const [repeatTarget, setRepeatTarget] = useState<RepeatOption>(1);
  const [currentLoop, setCurrentLoop] = useState(1);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const shouldAutoAdvanceRef = useRef(false);

  const singleSurahMaxAyat = useMemo(() => {
    const count = allEntries.filter((a) => a.surah === fromSurah).length;
    return Math.max(1, count || ayatList.length);
  }, [allEntries, fromSurah, ayatList.length]);

  const isSingleSurah = fromSurah === toSurah;

  const playableAyat = useMemo(() => {
    const fromNum = getSurahMushafNumber(fromSurah);
    const toNum = getSurahMushafNumber(toSurah);
    const minNum = Math.min(fromNum, toNum);
    const maxNum = Math.max(fromNum, toNum);

    if (fromNum === 999 || toNum === 999) {
      return ayatList
        .filter((a) => Boolean(a.audioUrl))
        .map((a) => ({
          surah: a.surah ?? surahName,
          nomorAyat: a.nomorAyat,
          audioUrl: a.audioUrl,
        }));
    }

    const rangeEntries = allEntries
      .filter((item) => {
        const num = getSurahMushafNumber(item.surah);
        if (num < minNum || num > maxNum || !item.audioUrl) return false;
        if (isSingleSurah) {
          const lo = Math.min(ayatStart, ayatEnd);
          const hi = Math.max(ayatStart, ayatEnd);
          return item.nomorAyat >= lo && item.nomorAyat <= hi;
        }
        return true;
      })
      .sort((a, b) => {
        const diff =
          getSurahMushafNumber(a.surah) - getSurahMushafNumber(b.surah);
        return diff !== 0 ? diff : a.nomorAyat - b.nomorAyat;
      });

    return rangeEntries;
  }, [
    allEntries,
    ayatEnd,
    ayatList,
    ayatStart,
    fromSurah,
    isSingleSurah,
    surahName,
    toSurah,
  ]);

  const currentAyat = playableAyat[currentIndex];

  const stopSelf = useCallback(() => {
    shouldAutoAdvanceRef.current = false;
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
  }, []);

  // Sync when parent surahName prop changes
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    releaseAudioFocus(stopSelf);
    shouldAutoAdvanceRef.current = false;
    const maxAyat = Math.max(
      1,
      allEntries.filter((a) => a.surah === surahName).length || ayatList.length
    );
    const initialInput = getInitialSurahInput(surahName);
    setFromSurah(surahName);
    setToSurah(surahName);
    setFromSurahInput(initialInput);
    setToSurahInput(initialInput);
    setAyatStart(1);
    setAyatEnd(maxAyat);
    setAyatStartInput("1");
    setAyatEndInput(String(maxAyat));
    setCurrentIndex(0);
    setCurrentLoop(1);
    setCurrentAyatRepeat(1);
    setIsPlaying(false);
    setIsLoading(false);
    setErrorMsg(null);
  }, [surahName, ayatList.length, allEntries, stopSelf]);

  // Apply playbackSpeed to active audio element whenever speed or track changes
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, currentIndex, currentAyat?.audioUrl]);

  useEffect(() => {
    return () => {
      releaseAudioFocus(stopSelf);
    };
  }, [stopSelf]);

  // Pause when external single-ayat audio starts
  useEffect(() => {
    if (externalStopSignal === 0) return;
    stopSelf();
  }, [externalStopSignal, stopSelf]);

  // Auto-play next track when advancing sequentially
  useEffect(() => {
    if (!shouldAutoAdvanceRef.current || !currentAyat?.audioUrl) return;
    const audio = audioRef.current;
    if (!audio) return;

    claimAudioFocus(stopSelf);
    audio.load();
    audio.playbackRate = playbackSpeed;
    audio
      .play()
      .then(() => {
        audio.playbackRate = playbackSpeed;
        setIsPlaying(true);
        setErrorMsg(null);
      })
      .catch(() => {
        setIsPlaying(false);
        shouldAutoAdvanceRef.current = false;
      });
  }, [currentIndex, currentLoop, currentAyatRepeat, currentAyat?.audioUrl, playbackSpeed, stopSelf]);

  if (playableAyat.length === 0) {
    return null;
  }

  const resolveSurahFromInput = (raw: string, fallback: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) return fallback;

    const byName = availableSurahs.find(
      (s) => s.nama.toLowerCase() === trimmed.toLowerCase()
    );
    if (byName) return byName.nama;

    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return fallback;

    const intNum = Math.trunc(parsed);
    const exactMatch = availableSurahs.find((s) => s.nomorSurat === intNum);
    if (exactMatch) return exactMatch.nama;

    const clamped = Math.max(78, Math.min(114, intNum));
    const clampedMatch = juz30Surahs.find((s) => s.nomorSurat === clamped);
    if (clampedMatch) return clampedMatch.nama;

    if (juz30Surahs.length > 0) {
      return juz30Surahs.reduce((best, curr) =>
        Math.abs(curr.nomorSurat - clamped) < Math.abs(best.nomorSurat - clamped)
          ? curr
          : best
      ).nama;
    }
    return fallback;
  };

  const commitSurahRange = (): {
    changed: boolean;
    resolvedFrom: string;
    resolvedTo: string;
  } => {
    const resolvedFrom = resolveSurahFromInput(fromSurahInput, fromSurah);
    const resolvedTo = resolveSurahFromInput(toSurahInput, toSurah);
    const fromNum = getSurahMushafNumber(resolvedFrom);
    const toNum = getSurahMushafNumber(resolvedTo);
    const finalFrom = fromNum > toNum ? resolvedTo : resolvedFrom;
    const finalTo = fromNum > toNum ? resolvedFrom : resolvedTo;

    const maxAyatForFrom = Math.max(
      1,
      allEntries.filter((a) => a.surah === finalFrom).length || ayatList.length
    );

    const parsedStart = Number(ayatStartInput.trim());
    const parsedEnd = Number(ayatEndInput.trim());
    const nextStart =
      ayatStartInput.trim() !== "" && Number.isFinite(parsedStart)
        ? Math.max(1, Math.min(maxAyatForFrom, Math.trunc(parsedStart)))
        : 1;
    const nextEnd =
      ayatEndInput.trim() !== "" && Number.isFinite(parsedEnd)
        ? Math.max(1, Math.min(maxAyatForFrom, Math.trunc(parsedEnd)))
        : maxAyatForFrom;

    const changed =
      finalFrom !== fromSurah ||
      finalTo !== toSurah ||
      nextStart !== ayatStart ||
      nextEnd !== ayatEnd;

    setFromSurah(finalFrom);
    setToSurah(finalTo);
    setFromSurahInput(getInitialSurahInput(finalFrom));
    setToSurahInput(getInitialSurahInput(finalTo));
    setAyatStart(nextStart);
    setAyatEnd(nextEnd);
    setAyatStartInput(String(nextStart));
    setAyatEndInput(String(nextEnd));

    if (changed) {
      setCurrentIndex(0);
      setCurrentLoop(1);
      setCurrentAyatRepeat(1);
    }

    return { changed, resolvedFrom: finalFrom, resolvedTo: finalTo };
  };

  const handleFromSurahChange = (nextFrom: string) => {
    const fromNum = getSurahMushafNumber(nextFrom);
    const toNum = getSurahMushafNumber(toSurah);
    const nextTo = fromNum > toNum ? nextFrom : toSurah;
    const nextMax = Math.max(
      1,
      allEntries.filter((a) => a.surah === nextFrom).length
    );

    shouldAutoAdvanceRef.current = false;
    if (audioRef.current) audioRef.current.pause();
    setIsPlaying(false);
    setFromSurah(nextFrom);
    setToSurah(nextTo);
    setFromSurahInput(getInitialSurahInput(nextFrom));
    setToSurahInput(getInitialSurahInput(nextTo));
    setAyatStart(1);
    setAyatEnd(nextMax);
    setAyatStartInput("1");
    setAyatEndInput(String(nextMax));
    setCurrentIndex(0);
    setCurrentLoop(1);
    setCurrentAyatRepeat(1);
  };

  const handleToSurahChange = (nextTo: string) => {
    const fromNum = getSurahMushafNumber(fromSurah);
    const toNum = getSurahMushafNumber(nextTo);
    const nextFrom = toNum < fromNum ? nextTo : fromSurah;

    shouldAutoAdvanceRef.current = false;
    if (audioRef.current) audioRef.current.pause();
    setIsPlaying(false);
    setFromSurah(nextFrom);
    setToSurah(nextTo);
    setFromSurahInput(getInitialSurahInput(nextFrom));
    setToSurahInput(getInitialSurahInput(nextTo));
    setCurrentIndex(0);
    setCurrentLoop(1);
    setCurrentAyatRepeat(1);
  };

  const handlePlayPause = async () => {
    const { changed } = commitSurahRange();
    const audio = audioRef.current;
    if (!audio || !currentAyat?.audioUrl) return;

    if (changed) {
      setErrorMsg(null);
      onPlayStart?.();
      claimAudioFocus(stopSelf);
      shouldAutoAdvanceRef.current = true;
      return;
    }

    if (audio.paused) {
      setErrorMsg(null);
      onPlayStart?.();
      claimAudioFocus(stopSelf);
      try {
        shouldAutoAdvanceRef.current = true;
        audio.playbackRate = playbackSpeed;
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
        shouldAutoAdvanceRef.current = false;
        setErrorMsg("Gagal memutar audio. Coba tekan Putar lagi.");
      }
    } else {
      shouldAutoAdvanceRef.current = false;
      audio.pause();
      setIsPlaying(false);
      releaseAudioFocus(stopSelf);
    }
  };

  const handleStopReset = () => {
    const audio = audioRef.current;
    shouldAutoAdvanceRef.current = false;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setIsPlaying(false);
    setIsLoading(false);
    setCurrentIndex(0);
    setCurrentLoop(1);
    setCurrentAyatRepeat(1);
    setErrorMsg(null);
  };

  const handleJumpTo = (index: number) => {
    setErrorMsg(null);
    if (isPlaying) {
      shouldAutoAdvanceRef.current = true;
    }
    setCurrentIndex(index);
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      handleJumpTo(currentIndex - 1);
    }
  };

  const handleNext = () => {
    if (currentIndex + 1 < playableAyat.length) {
      handleJumpTo(currentIndex + 1);
    }
  };

  const handleEnded = () => {
    if (currentIndex + 1 < playableAyat.length) {
      shouldAutoAdvanceRef.current = true;
      setCurrentIndex((prev) => prev + 1);
      return;
    }

    // End of current ayat range / surah range
    if (currentAyatRepeat < ayatRepeatTarget) {
      shouldAutoAdvanceRef.current = true;
      setCurrentAyatRepeat((prev) => prev + 1);
      setCurrentIndex(0);
      return;
    }

    const canRepeatRange =
      repeatEnabled &&
      (repeatTarget === "loop" || currentLoop < repeatTarget);

    if (canRepeatRange) {
      shouldAutoAdvanceRef.current = true;
      setCurrentAyatRepeat(1);
      setCurrentLoop((prev) => prev + 1);
      setCurrentIndex(0);
    } else {
      shouldAutoAdvanceRef.current = false;
      setIsPlaying(false);
      setCurrentIndex(0);
      setCurrentLoop(1);
      setCurrentAyatRepeat(1);
    }
  };

  const loopLabel = !repeatEnabled
    ? "1/1"
    : repeatTarget === "loop"
      ? `${currentLoop}/∞`
      : `${currentLoop}/${repeatTarget}`;

  const loAyat = Math.min(ayatStart, ayatEnd);
  const hiAyat = Math.max(ayatStart, ayatEnd);

  return (
    <section className="rounded-2xl border border-emerald-200 bg-white p-4 sm:p-5 shadow-sm space-y-4">
      <audio
        ref={audioRef}
        src={currentAyat?.audioUrl}
        preload="none"
        onLoadStart={() => setIsLoading(true)}
        onLoadedMetadata={() => {
          if (audioRef.current) {
            audioRef.current.playbackRate = playbackSpeed;
          }
        }}
        onCanPlay={() => setIsLoading(false)}
        onPlaying={() => {
          if (audioRef.current) {
            audioRef.current.playbackRate = playbackSpeed;
          }
          setIsLoading(false);
          setIsPlaying(true);
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={handleEnded}
        onError={() => {
          setIsLoading(false);
          setIsPlaying(false);
          shouldAutoAdvanceRef.current = false;
          setErrorMsg(
            `Gagal memuat audio ${currentAyat?.surah ?? ""} Ayat ${
              currentAyat?.nomorAyat ?? ""
            }.`
          );
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
            Pemutar Surah Penuh &amp; Rentang
          </p>
          <h2 className="text-sm sm:text-base font-bold text-stone-900">
            Surah {currentAyat?.surah ?? fromSurah} Ayat{" "}
            {currentAyat?.nomorAyat ?? 1} &mdash; Putaran {loopLabel}
          </h2>
          {isSingleSurah && ayatRepeatTarget > 1 && (
            <p className="text-xs font-semibold text-teal-700">
              {fromSurah} ayat {loAyat}
              {hiAyat > loAyat ? `–${hiAyat}` : ""} &mdash; Ulangan{" "}
              {currentAyatRepeat}/{ayatRepeatTarget}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
            {currentIndex + 1} / {playableAyat.length}
          </span>
          {isLoading && (
            <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">
              Memuat...
            </span>
          )}
        </div>
      </div>

      {/* Surah & Ayat Range Selectors */}
      <div className="grid gap-2.5 rounded-xl border border-stone-200 bg-stone-50 p-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label
            htmlFor="player-from-surah-input"
            className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500"
          >
            Surah Awal (78–114)
          </label>
          <div className="mt-1 flex items-center gap-1.5">
            <input
              id="player-from-surah-input"
              type="text"
              inputMode="numeric"
              value={fromSurahInput}
              onChange={(e) => setFromSurahInput(e.target.value)}
              onBlur={() => commitSurahRange()}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitSurahRange();
                }
              }}
              placeholder="78–114"
              aria-label="Ketik nomor atau nama surah awal"
              className="w-20 shrink-0 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-semibold text-stone-800 focus:border-emerald-600 focus:outline-none"
            />
            <select
              id="player-from-surah"
              aria-label="Pilih surah awal"
              value={fromSurah}
              onChange={(e) => handleFromSurahChange(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-semibold text-stone-800"
            >
              {surahName === "Al-Fatihah" && (
                <option value="Al-Fatihah">1. Al-Fatihah</option>
              )}
              {juz30Surahs.map((s) => (
                <option key={s.nama} value={s.nama}>
                  {formatSurahLabel(s.nama)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="player-to-surah-input"
            className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500"
          >
            Surah Akhir (78–114)
          </label>
          <div className="mt-1 flex items-center gap-1.5">
            <input
              id="player-to-surah-input"
              type="text"
              inputMode="numeric"
              value={toSurahInput}
              onChange={(e) => setToSurahInput(e.target.value)}
              onBlur={() => commitSurahRange()}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitSurahRange();
                }
              }}
              placeholder="78–114"
              aria-label="Ketik nomor atau nama surah akhir"
              className="w-20 shrink-0 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-semibold text-stone-800 focus:border-emerald-600 focus:outline-none"
            />
            <select
              id="player-to-surah"
              aria-label="Pilih surah akhir"
              value={toSurah}
              onChange={(e) => handleToSurahChange(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-semibold text-stone-800"
            >
              {surahName === "Al-Fatihah" && (
                <option value="Al-Fatihah">1. Al-Fatihah</option>
              )}
              {juz30Surahs.map((s) => (
                <option key={s.nama} value={s.nama}>
                  {formatSurahLabel(s.nama)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            Rentang Ayat {isSingleSurah ? "" : "(1 Surah)"}
          </label>
          <div className="mt-1 flex items-center gap-1.5">
            <input
              type="text"
              inputMode="numeric"
              disabled={!isSingleSurah}
              value={ayatStartInput}
              onChange={(e) => setAyatStartInput(e.target.value)}
              onBlur={() => commitSurahRange()}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitSurahRange();
                }
              }}
              placeholder="1"
              aria-label="Dari ayat"
              className="w-16 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-semibold text-stone-800 focus:border-emerald-600 focus:outline-none disabled:opacity-50"
            />
            <span className="text-xs text-stone-500">s/d</span>
            <input
              type="text"
              inputMode="numeric"
              disabled={!isSingleSurah}
              value={ayatEndInput}
              onChange={(e) => setAyatEndInput(e.target.value)}
              onBlur={() => commitSurahRange()}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitSurahRange();
                }
              }}
              placeholder={String(singleSurahMaxAyat)}
              aria-label="Sampai ayat"
              className="w-16 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-semibold text-stone-800 focus:border-emerald-600 focus:outline-none disabled:opacity-50"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="player-ayat-repeat"
            className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500"
          >
            Ulangi Ayat/Rentang
          </label>
          <select
            id="player-ayat-repeat"
            value={String(ayatRepeatTarget)}
            onChange={(e) => {
              setAyatRepeatTarget(Number(e.target.value) as AyatRepeatOption);
              setCurrentAyatRepeat(1);
            }}
            className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-800"
          >
            <option value="1">1x</option>
            <option value="2">2x</option>
            <option value="3">3x</option>
            <option value="5">5x</option>
          </select>
        </div>
      </div>

      {/* Playback & Range Repeat Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentIndex === 0}
            aria-label="Ayat sebelumnya"
            className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-100 disabled:opacity-40"
          >
            &laquo; Prev
          </button>

          <button
            type="button"
            onClick={() => void handlePlayPause()}
            className="rounded-xl bg-emerald-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition hover:bg-emerald-800"
          >
            {isPlaying ? "❚❚ Jeda" : "▶ Putar"}
          </button>

          <button
            type="button"
            onClick={handleStopReset}
            className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-100"
          >
            ■ Stop / Reset
          </button>

          <button
            type="button"
            onClick={handleNext}
            disabled={currentIndex + 1 >= playableAyat.length}
            aria-label="Ayat berikutnya"
            className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-100 disabled:opacity-40"
          >
            Next &raquo;
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRepeatEnabled((prev) => !prev)}
            className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              repeatEnabled
                ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                : "border-stone-300 bg-white text-stone-600"
            }`}
          >
            Repeat: {repeatEnabled ? "Aktif" : "Nonaktif"}
          </button>

          <select
            aria-label="Jumlah pengulangan rentang surah"
            value={String(repeatTarget)}
            disabled={!repeatEnabled}
            onChange={(e) => {
              const val = e.target.value;
              setRepeatTarget(
                val === "loop" ? "loop" : (Number(val) as 1 | 2 | 3 | 5)
              );
              setCurrentLoop(1);
            }}
            className="rounded-xl border border-stone-300 bg-stone-50 px-2.5 py-2 text-xs font-semibold text-stone-800 disabled:opacity-50"
          >
            <option value="1">1x</option>
            <option value="2">2x</option>
            <option value="3">3x</option>
            <option value="5">5x</option>
            <option value="loop">Ulangi Terus</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-100 bg-stone-50/70 px-3 py-2">
        <PlaybackSpeedControl
          speed={playbackSpeed}
          onChange={(nextSpeed) => {
            setPlaybackSpeed(nextSpeed);
            saveStoredPlaybackSpeed(nextSpeed);
            if (audioRef.current) {
              audioRef.current.playbackRate = nextSpeed;
            }
          }}
          compact
        />
      </div>

      {errorMsg && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800">
          {errorMsg}
        </p>
      )}

      <div className="flex max-h-24 flex-wrap items-center gap-1.5 overflow-y-auto border-t border-stone-100 pt-3">
        {playableAyat.map((item, idx) => {
          const isActive = idx === currentIndex;
          const label = isSingleSurah
            ? String(item.nomorAyat)
            : `${getSurahMushafNumber(item.surah)}:${item.nomorAyat}`;
          return (
            <button
              key={`${item.surah}-${item.nomorAyat}`}
              type="button"
              onClick={() => handleJumpTo(idx)}
              className={`h-7 min-w-[1.75rem] rounded-lg px-2 text-xs font-bold transition ${
                isActive
                  ? "bg-emerald-700 text-white shadow-sm"
                  : "bg-stone-100 text-stone-700 hover:bg-emerald-50 hover:text-emerald-800"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
    </section>
  );
}
