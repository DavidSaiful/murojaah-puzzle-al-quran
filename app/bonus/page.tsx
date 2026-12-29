"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import laguData from "@/data/lagu-islami.json";
import PlaybackSpeedControl from "@/components/PlaybackSpeedControl";
import {
  claimAudioFocus,
  getStoredPlaybackSpeed,
  type PlaybackSpeed,
  releaseAudioFocus,
  saveStoredPlaybackSpeed,
} from "@/lib/audioManager";

export interface LaguIslamiItem {
  id: string;
  judul: string;
  artis?: string;
  kategori?: string;
  audioUrl: string;
  lirik?: string;
  keterangan: string;
}

type RepeatOption = 1 | 2 | 3 | 5 | "loop";

const REPEAT_OPTIONS: { value: RepeatOption; label: string }[] = [
  { value: 1, label: "1x" },
  { value: 2, label: "2x" },
  { value: 3, label: "3x" },
  { value: 5, label: "5x" },
  { value: "loop", label: "Ulangi Terus" },
];

export default function BonusLaguIslamiPage() {
  const songs = useMemo(() => laguData as LaguIslamiItem[], []);

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(songs.map((s) => s.kategori).filter((k): k is string => Boolean(k)))
    );
    return ["Semua", ...unique];
  }, [songs]);

  const [selectedCategory, setSelectedCategory] = useState<string>("Semua");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [repeatTarget, setRepeatTarget] = useState<RepeatOption>(1);
  const [currentRepeat, setCurrentRepeat] = useState(1);
  const [speed, setSpeed] = useState<PlaybackSpeed>(() =>
    getStoredPlaybackSpeed()
  );
  const [expandedLyrics, setExpandedLyrics] = useState<Record<string, boolean>>(
    {}
  );
  const [audioErrors, setAudioErrors] = useState<Record<string, string>>({});

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeIdRef = useRef<string | null>(null);
  const repeatTargetRef = useRef<RepeatOption>(repeatTarget);
  const currentRepeatRef = useRef<number>(currentRepeat);
  const speedRef = useRef<PlaybackSpeed>(speed);

  activeIdRef.current = activeId;
  repeatTargetRef.current = repeatTarget;
  currentRepeatRef.current = currentRepeat;
  speedRef.current = speed;

  const filteredSongs = useMemo(() => {
    if (selectedCategory === "Semua") return songs;
    return songs.filter((s) => s.kategori === selectedCategory);
  }, [songs, selectedCategory]);

  const activeSong = useMemo(
    () => songs.find((s) => s.id === activeId) ?? null,
    [songs, activeId]
  );

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      if (audioRef.current.readyState > 0) {
        audioRef.current.currentTime = 0;
      }
    }
    setIsPlaying(false);
    setActiveId(null);
    setCurrentRepeat(1);
    releaseAudioFocus(stopAudio);
  }, []);

  useEffect(() => {
    return () => {
      stopAudio();
    };
  }, [stopAudio]);

  const handleSpeedChange = (nextSpeed: PlaybackSpeed) => {
    setSpeed(nextSpeed);
    saveStoredPlaybackSpeed(nextSpeed);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
    }
  };

  const handleAudioEnded = () => {
    const audio = audioRef.current;
    if (!audio || !activeIdRef.current) return;

    const target = repeatTargetRef.current;
    const count = currentRepeatRef.current;

    if (target === "loop" || count < target) {
      const nextCount = count + 1;
      setCurrentRepeat(nextCount);
      audio.currentTime = 0;
      audio.playbackRate = speedRef.current;
      audio.play().catch(() => {
        if (activeIdRef.current) {
          setAudioErrors((prev) => ({
            ...prev,
            [activeIdRef.current as string]: "Audio tidak tersedia",
          }));
        }
        stopAudio();
      });
    } else {
      stopAudio();
    }
  };

  const handleAudioError = () => {
    const failedId = activeIdRef.current;
    if (failedId) {
      setAudioErrors((prev) => ({
        ...prev,
        [failedId]: "Audio tidak tersedia",
      }));
    }
    stopAudio();
  };

  const handleTogglePlay = (song: LaguIslamiItem) => {
    const audio = audioRef.current;
    if (!audio) return;

    // Toggle pause/resume on the currently selected song
    if (activeId === song.id) {
      if (isPlaying) {
        audio.pause();
        setIsPlaying(false);
      } else {
        claimAudioFocus(stopAudio);
        audio.playbackRate = speed;
        audio
          .play()
          .then(() => {
            setIsPlaying(true);
          })
          .catch(() => {
            setAudioErrors((prev) => ({
              ...prev,
              [song.id]: "Audio tidak tersedia",
            }));
            stopAudio();
          });
      }
      return;
    }

    // Start a new song
    setAudioErrors((prev) => {
      if (!prev[song.id]) return prev;
      const next = { ...prev };
      delete next[song.id];
      return next;
    });

    if (!song.audioUrl || song.audioUrl.trim().length === 0) {
      setAudioErrors((prev) => ({
        ...prev,
        [song.id]: "Audio tidak tersedia",
      }));
      return;
    }

    claimAudioFocus(stopAudio);
    setActiveId(song.id);
    setCurrentRepeat(1);
    audio.src = song.audioUrl;
    audio.playbackRate = speed;
    audio
      .play()
      .then(() => {
        setIsPlaying(true);
      })
      .catch(() => {
        setAudioErrors((prev) => ({
          ...prev,
          [song.id]: "Audio tidak tersedia",
        }));
        stopAudio();
      });
  };

  const toggleLyrics = (songId: string) => {
    setExpandedLyrics((prev) => ({ ...prev, [songId]: !prev[songId] }));
  };

  return (
    <div className="space-y-6">
      <audio
        ref={audioRef}
        preload="none"
        onEnded={handleAudioEnded}
        onError={handleAudioError}
        className="hidden"
      />

      {/* Header */}
      <section className="rounded-2xl border border-emerald-900/10 bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 p-6 text-white shadow-md sm:p-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-emerald-50">
              <span aria-hidden="true">&#10024;</span>
              <span>Bonus Relaksasi &amp; Tadabbur</span>
            </span>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Bonus: Kumpulan Lagu Islami
            </h1>
            <p className="max-w-2xl text-sm text-emerald-50/90 sm:text-base">
              Dengarkan lantunan sholawat, nasyid, dan lagu religi pilihan untuk
              menemani waktu istirahat maupun murojaah harian Anda.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
          >
            &larr; Kembali ke Dashboard
          </Link>
        </div>
      </section>

      {/* Player Controls & Status Bar */}
      <section className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                isPlaying
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "bg-emerald-50 text-emerald-700"
              }`}
              aria-hidden="true"
            >
              {isPlaying ? (
                <span className="flex items-end gap-0.5 h-4">
                  <span className="w-1 bg-white rounded-full animate-pulse h-2.5" />
                  <span className="w-1 bg-white rounded-full animate-pulse h-4" />
                  <span className="w-1 bg-white rounded-full animate-pulse h-3" />
                </span>
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  className="h-5 w-5"
                >
                  <path d="M9 18V5l12-2v13" />
                  <circle cx="6" cy="18" r="3" />
                  <circle cx="18" cy="16" r="3" />
                </svg>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                {activeSong
                  ? isPlaying
                    ? "Sedang Diputar"
                    : "Dijeda"
                  : "Pemutar Audio Siap"}
              </p>
              <p className="truncate text-sm font-bold text-stone-900">
                {activeSong
                  ? `${activeSong.judul}${
                      activeSong.artis ? ` — ${activeSong.artis}` : ""
                    }`
                  : "Pilih salah satu lagu di bawah untuk memutar"}
              </p>
              {activeSong && (
                <p className="text-xs text-stone-500">
                  Putaran ke-{currentRepeat}
                  {repeatTarget === "loop" ? " (Ulangi Terus)" : ` dari ${repeatTarget}x`}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <PlaybackSpeedControl
              speed={speed}
              onChange={handleSpeedChange}
              compact
            />

            <div
              className="inline-flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Pengulangan"
            >
              <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 mr-0.5">
                Ulang:
              </span>
              {REPEAT_OPTIONS.map((opt) => {
                const isSelected = repeatTarget === opt.value;
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => setRepeatTarget(opt.value)}
                    aria-pressed={isSelected}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                      isSelected
                        ? "border-teal-700 bg-teal-700 text-white shadow-sm"
                        : "border-stone-300 bg-white text-stone-700 hover:border-teal-400 hover:bg-teal-50 hover:text-teal-800"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {activeSong && (
              <button
                type="button"
                onClick={stopAudio}
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
              >
                Berhenti
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Category Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "border-emerald-700 bg-emerald-700 text-white shadow-sm"
                    : "border-stone-200 bg-white text-stone-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
        <span className="text-xs font-medium text-stone-500">
          Menampilkan {filteredSongs.length} dari {songs.length} lagu
        </span>
      </div>

      {/* Song Cards Grid */}
      <section className="grid gap-4 sm:grid-cols-2">
        {filteredSongs.map((song) => {
          const isCurrent = activeId === song.id;
          const isSongPlaying = isCurrent && isPlaying;
          const isLyricsOpen = Boolean(expandedLyrics[song.id]);
          const errorMessage = audioErrors[song.id];

          return (
            <article
              key={song.id}
              className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-sm transition ${
                isCurrent
                  ? "border-emerald-500 ring-2 ring-emerald-500/20"
                  : "border-stone-200 hover:border-emerald-300 hover:shadow-md"
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {song.kategori && (
                        <span className="inline-flex items-center rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 border border-teal-200/80">
                          {song.kategori}
                        </span>
                      )}
                      {isCurrent && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                          <span
                            className={`h-1.5 w-1.5 rounded-full bg-emerald-600 ${
                              isSongPlaying ? "animate-ping" : ""
                            }`}
                          />
                          {isSongPlaying ? "Sedang Diputar" : "Dijeda"}
                        </span>
                      )}
                    </div>
                    <h2 className="text-lg font-bold text-stone-900 truncate">
                      {song.judul}
                    </h2>
                    {song.artis && (
                      <p className="text-xs font-medium text-emerald-700">
                        {song.artis}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleTogglePlay(song)}
                    aria-label={
                      isSongPlaying
                        ? `Jeda ${song.judul}`
                        : `Putar ${song.judul}`
                    }
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2 ${
                      isSongPlaying
                        ? "bg-amber-600 text-white hover:bg-amber-700"
                        : "bg-emerald-700 text-white hover:bg-emerald-800"
                    }`}
                  >
                    {isSongPlaying ? (
                      <>
                        <svg
                          viewBox="0 0 24 24"
                          fill="currentColor"
                          className="h-4 w-4"
                          aria-hidden="true"
                        >
                          <rect x="6" y="4" width="4" height="16" rx="1" />
                          <rect x="14" y="4" width="4" height="16" rx="1" />
                        </svg>
                        <span>Jeda</span>
                      </>
                    ) : (
                      <>
                        <svg
                          viewBox="0 0 24 24"
                          fill="currentColor"
                          className="h-4 w-4"
                          aria-hidden="true"
                        >
                          <path d="M8 5v14l11-7z" />
                        </svg>
                        <span>{isCurrent ? "Lanjutkan" : "Putar"}</span>
                      </>
                    )}
                  </button>
                </div>

                <p className="text-sm leading-relaxed text-stone-600">
                  {song.keterangan}
                </p>

                {errorMessage && (
                  <p
                    role="alert"
                    className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
                  >
                    {errorMessage}
                  </p>
                )}
              </div>

              {song.lirik && (
                <div className="mt-4 border-t border-stone-100 pt-3">
                  <button
                    type="button"
                    onClick={() => toggleLyrics(song.id)}
                    aria-expanded={isLyricsOpen}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
                  >
                    {isLyricsOpen ? "Sembunyikan Lirik" : "Lihat Lirik"}
                  </button>
                  {isLyricsOpen && (
                    <pre className="mt-2 whitespace-pre-wrap rounded-xl border border-emerald-100 bg-emerald-50/50 p-3 font-sans text-xs leading-relaxed text-stone-700">
                      {song.lirik}
                    </pre>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
