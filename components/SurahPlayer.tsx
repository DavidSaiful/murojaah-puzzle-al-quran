"use client";

import { useEffect, useRef, useState } from "react";

export interface SurahPlayerAyat {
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

export default function SurahPlayer({
  surahName,
  ayatList,
  externalStopSignal = 0,
  onPlayStart,
}: SurahPlayerProps) {
  const playableAyat = ayatList.filter((a) => Boolean(a.audioUrl));
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [repeatEnabled, setRepeatEnabled] = useState(true);
  const [repeatTarget, setRepeatTarget] = useState<RepeatOption>(1);
  const [currentLoop, setCurrentLoop] = useState(1);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const shouldAutoAdvanceRef = useRef(false);

  const currentAyat = playableAyat[currentIndex];

  // Reset when surah changes
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    shouldAutoAdvanceRef.current = false;
    setCurrentIndex(0);
    setCurrentLoop(1);
    setIsPlaying(false);
    setIsLoading(false);
    setErrorMsg(null);
  }, [surahName]);

  // Pause when external single-ayat audio starts
  useEffect(() => {
    if (externalStopSignal === 0) return;
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
    shouldAutoAdvanceRef.current = false;
    setIsPlaying(false);
  }, [externalStopSignal]);

  // Auto-play next track when advancing sequentially
  useEffect(() => {
    if (!shouldAutoAdvanceRef.current || !currentAyat?.audioUrl) return;
    const audio = audioRef.current;
    if (!audio) return;

    audio.load();
    audio
      .play()
      .then(() => {
        setIsPlaying(true);
        setErrorMsg(null);
      })
      .catch(() => {
        setIsPlaying(false);
        shouldAutoAdvanceRef.current = false;
      });
  }, [currentIndex, currentLoop, currentAyat?.audioUrl]);

  if (playableAyat.length === 0) {
    return null;
  }

  const handlePlayPause = async () => {
    const audio = audioRef.current;
    if (!audio || !currentAyat?.audioUrl) return;

    if (audio.paused) {
      setErrorMsg(null);
      onPlayStart?.();
      try {
        shouldAutoAdvanceRef.current = true;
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
    }
  };

  const handleStop = () => {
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

    // End of surah reached
    const canRepeat =
      repeatEnabled &&
      (repeatTarget === "loop" || currentLoop < repeatTarget);

    if (canRepeat) {
      shouldAutoAdvanceRef.current = true;
      setCurrentLoop((prev) => prev + 1);
      setCurrentIndex(0);
    } else {
      shouldAutoAdvanceRef.current = false;
      setIsPlaying(false);
      setCurrentIndex(0);
      setCurrentLoop(1);
    }
  };

  const loopLabel = !repeatEnabled
    ? "1/1"
    : repeatTarget === "loop"
      ? `${currentLoop}/∞`
      : `${currentLoop}/${repeatTarget}`;

  return (
    <section className="rounded-2xl border border-emerald-200 bg-white p-4 sm:p-5 shadow-sm space-y-4">
      <audio
        ref={audioRef}
        src={currentAyat?.audioUrl}
        preload="none"
        onLoadStart={() => setIsLoading(true)}
        onCanPlay={() => setIsLoading(false)}
        onPlaying={() => {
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
            `Gagal memuat audio Ayat ${currentAyat?.nomorAyat ?? ""}.`
          );
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
            Pemutar Surah Penuh
          </p>
          <h2 className="text-sm sm:text-base font-bold text-stone-900">
            Surah {surahName} &bull; Ayat {currentAyat?.nomorAyat ?? 1} dari{" "}
            {playableAyat.length}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
            Putaran {loopLabel}
          </span>
          {isLoading && (
            <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">
              Memuat...
            </span>
          )}
        </div>
      </div>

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
            onClick={handleStop}
            className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-100"
          >
            ■ Stop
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
            aria-label="Jumlah pengulangan"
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

      {errorMsg && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800">
          {errorMsg}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-1.5 border-t border-stone-100 pt-3">
        {playableAyat.map((item, idx) => {
          const isActive = idx === currentIndex;
          return (
            <button
              key={item.nomorAyat}
              type="button"
              onClick={() => handleJumpTo(idx)}
              className={`h-7 min-w-[1.75rem] rounded-lg px-2 text-xs font-bold transition ${
                isActive
                  ? "bg-emerald-700 text-white shadow-sm"
                  : "bg-stone-100 text-stone-700 hover:bg-emerald-50 hover:text-emerald-800"
              }`}
            >
              {item.nomorAyat}
            </button>
          );
        })}
      </div>
    </section>
  );
}
