"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import ayatData from "@/data/ayat.json";
import {
  getStoredRewardFallback,
  getStoredUserProfile,
  hitungLencana,
  saveStoredRewardFallback,
  updateStreak,
} from "@/lib/reward";
import {
  AyatEntry,
  buildSambungQuestionsForSurah,
  hitungBintangSambung,
  hitungPoinSambung,
  SambungQuestion,
} from "@/lib/sambungAyat";
import { formatSurahLabel, sortSurahsByMushaf } from "@/lib/surahOrder";

export default function SambungAyatPage() {
  const entries = ayatData as AyatEntry[];

  const surahOptions = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of entries) {
      map.set(item.surah, (map.get(item.surah) ?? 0) + 1);
    }
    return sortSurahsByMushaf(
      Array.from(map.entries()).map(([nama, jumlahAyat]) => ({
        nama,
        jumlahAyat,
      }))
    ).filter((item) => item.nomorSurat >= 78 && item.nomorSurat <= 114);
  }, [entries]);

  const [selectedSurah, setSelectedSurah] = useState<string>(
    surahOptions[0]?.nama ?? ""
  );
  const [questions, setQuestions] = useState<SambungQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [benarCount, setBenarCount] = useState(0);
  const [salahCount, setSalahCount] = useState(0);
  const [poinSesi, setPoinSesi] = useState(0);
  const [selesai, setSelesai] = useState(false);

  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const sessionStartRef = useRef<number>(Date.now());

  const startSurah = (surahName: string) => {
    setSelectedSurah(surahName);
    setQuestions(buildSambungQuestionsForSurah(surahName, entries));
    setCurrentIndex(0);
    setSelectedOption(null);
    setBenarCount(0);
    setSalahCount(0);
    setPoinSesi(0);
    setSelesai(false);
    setSyncNotice(null);
    sessionStartRef.current = Date.now();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlayingAudio(false);
  };

  useEffect(() => {
    if (selectedSurah) {
      startSurah(selectedSurah);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentQuestion = questions[currentIndex];

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlayingAudio(false);
  }, [currentIndex]);

  const handleToggleAudio = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      try {
        await audio.play();
      } catch {
        setIsPlayingAudio(false);
      }
    } else {
      audio.pause();
    }
  };

  const handleChooseOption = (option: string) => {
    if (selectedOption !== null || !currentQuestion) return;
    setSelectedOption(option);

    if (option === currentQuestion.correctContinuation) {
      setBenarCount((prev) => prev + 1);
      setPoinSesi((prev) => prev + 10);
    } else {
      setSalahCount((prev) => prev + 1);
      setPoinSesi((prev) => Math.max(0, prev - 5));
    }
  };

  const finalizeSession = async (finalBenar: number, finalSalah: number) => {
    const waktuDetik = Math.max(
      1,
      Math.round((Date.now() - sessionStartRef.current) / 1000)
    );
    const sessionScore = hitungPoinSambung({
      benar: finalBenar,
      salah: finalSalah,
    });
    const bintang = hitungBintangSambung(finalSalah);
    setPoinSesi(sessionScore);

    const profile = getStoredUserProfile();
    const fallback = getStoredRewardFallback();

    let prevTotalScore = fallback.totalScore;
    let prevStreak = fallback.streak;
    let prevSesiSelesai = fallback.sesiSelesai;

    try {
      const scoreGetRes = await fetch(
        `/api/score?userId=${encodeURIComponent(profile.userId)}`
      );
      if (scoreGetRes.ok) {
        const json = (await scoreGetRes.json()) as {
          data?: {
            totalScore?: number;
            streak?: number;
            sesiSelesai?: number;
          } | null;
        };
        if (json.data) {
          if (typeof json.data.totalScore === "number") {
            prevTotalScore = json.data.totalScore;
          }
          if (typeof json.data.streak === "number") {
            prevStreak = json.data.streak;
          }
          if (typeof json.data.sesiSelesai === "number") {
            prevSesiSelesai = json.data.sesiSelesai;
          }
        }
      }
    } catch {
      // use localStorage fallback
    }

    const newTotalScore = prevTotalScore + sessionScore;
    const newStreak = updateStreak(prevStreak, finalSalah === 0);
    const newSesiSelesai = prevSesiSelesai + 1;
    const badges = hitungLencana({
      totalScore: newTotalScore,
      streak: newStreak,
      sesiSelesai: newSesiSelesai,
    });

    saveStoredRewardFallback({
      totalScore: newTotalScore,
      streak: newStreak,
      badges,
      sesiSelesai: newSesiSelesai,
    });

    try {
      const [scoreRes, sessionRes] = await Promise.all([
        fetch("/api/score", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: profile.userId,
            name: profile.name,
            totalScore: newTotalScore,
            streak: newStreak,
            badges,
            sesiSelesai: newSesiSelesai,
            lastPlayed: new Date().toISOString(),
          }),
        }),
        fetch("/api/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: profile.userId,
            mode: "sambung-ayat",
            surah: selectedSurah,
            ayat: questions.length,
            score: sessionScore,
            waktu: waktuDetik,
            bintang,
            benar: finalBenar,
            salah: finalSalah,
          }),
        }),
      ]);

      if (!scoreRes.ok || !sessionRes.ok) {
        setSyncNotice(
          "Disimpan ke penyimpanan lokal (Google Drive belum aktif)."
        );
      }
    } catch {
      setSyncNotice("Disimpan ke penyimpanan lokal (gagal terhubung ke Drive).");
    }
  };

  const handleNext = () => {
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((prev) => prev + 1);
      setSelectedOption(null);
    } else {
      setSelesai(true);
      void finalizeSession(benarCount, salahCount);
    }
  };

  const finalScore = hitungPoinSambung({
    benar: benarCount,
    salah: salahCount,
  });
  const finalStars = hitungBintangSambung(salahCount);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="rounded-2xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 p-6 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-50">
              Mode Permainan
            </span>
            <h1 className="mt-2 text-2xl font-bold tracking-tight">
              Sambung Ayat &bull; {formatSurahLabel(selectedSurah)}
            </h1>
            <p className="mt-1 text-sm text-emerald-50/90">
              Lanjutkan potongan awal ayat dengan memilih lanjutan yang tepat.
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

      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex-1 min-w-[220px]">
            <label
              htmlFor="sambung-surah-select"
              className="block text-xs font-semibold uppercase tracking-wider text-stone-500"
            >
              Pilih Surah (Juz 30)
            </label>
            <select
              id="sambung-surah-select"
              value={selectedSurah}
              onChange={(e) => startSurah(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2.5 text-sm font-semibold text-stone-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            >
              {surahOptions.map((item) => (
                <option key={item.nama} value={item.nama}>
                  {formatSurahLabel(item.nama)} ({item.jumlahAyat} Ayat)
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-emerald-50 px-3.5 py-2 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                Poin
              </p>
              <p className="text-lg font-extrabold text-emerald-900">
                {selesai ? finalScore : poinSesi}
              </p>
            </div>
            <div className="rounded-xl bg-stone-100 px-3.5 py-2 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                Benar / Salah
              </p>
              <p className="text-lg font-extrabold text-stone-800">
                <span className="text-emerald-700">{benarCount}</span> /{" "}
                <span className="text-rose-600">{salahCount}</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {selesai ? (
        <section className="rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm space-y-6">
          <div>
            <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-2xl font-bold text-emerald-700">
              ✓
            </span>
            <h2 className="mt-3 text-2xl font-bold text-stone-900">
              Sambung Ayat Selesai!
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              Surah {formatSurahLabel(selectedSurah)} ({questions.length} Ayat)
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-emerald-50 p-4">
              <p className="text-xs font-semibold uppercase text-emerald-700">
                Benar
              </p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-900">
                {benarCount}
              </p>
            </div>
            <div className="rounded-xl bg-rose-50 p-4">
              <p className="text-xs font-semibold uppercase text-rose-700">
                Salah
              </p>
              <p className="mt-1 text-2xl font-extrabold text-rose-900">
                {salahCount}
              </p>
            </div>
            <div className="rounded-xl bg-teal-50 p-4">
              <p className="text-xs font-semibold uppercase text-teal-700">
                Total Poin
              </p>
              <p className="mt-1 text-2xl font-extrabold text-teal-900">
                {finalScore}
              </p>
            </div>
            <div className="rounded-xl bg-amber-50 p-4">
              <p className="text-xs font-semibold uppercase text-amber-700">
                Bintang
              </p>
              <p className="mt-1 text-2xl font-extrabold text-amber-600">
                {"★".repeat(finalStars)}
              </p>
            </div>
          </div>

          {salahCount === 0 && (
            <p className="text-xs font-semibold text-emerald-700">
              Bonus +5 poin tanpa salah!
            </p>
          )}

          {syncNotice && (
            <p className="text-xs text-stone-500">{syncNotice}</p>
          )}

          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => startSurah(selectedSurah)}
              className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
            >
              Main Lagi
            </button>
            <Link
              href="/"
              className="rounded-xl border border-stone-300 px-5 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-100"
            >
              Kembali ke Dashboard
            </Link>
          </div>
        </section>
      ) : currentQuestion ? (
        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3">
            <span className="inline-flex h-8 items-center rounded-full bg-emerald-700 px-3 text-xs font-bold text-white">
              Ayat {currentQuestion.ayat.nomorAyat} dari {questions.length}
            </span>

            {currentQuestion.ayat.audioUrl && (
              <div>
                <audio
                  ref={audioRef}
                  src={currentQuestion.ayat.audioUrl}
                  preload="none"
                  onPlay={() => setIsPlayingAudio(true)}
                  onPause={() => setIsPlayingAudio(false)}
                  onEnded={() => setIsPlayingAudio(false)}
                />
                <button
                  type="button"
                  onClick={handleToggleAudio}
                  className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
                >
                  {isPlayingAudio
                    ? "❚❚ Jeda Audio Tilawah"
                    : "▶ Putar Audio Tilawah"}
                </button>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-5 text-center space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Potongan Awal Ayat
            </p>
            <p
              dir="rtl"
              className="font-arabic text-3xl leading-loose text-emerald-950"
            >
              {currentQuestion.promptWords}{" "}
              <span className="text-emerald-600">...</span>
            </p>
            <p className="text-xs text-stone-600">
              Arti: &ldquo;{currentQuestion.ayat.arti}&rdquo;
            </p>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Pilih Lanjutan Ayat yang Tepat
            </p>
            <div className="grid gap-3">
              {currentQuestion.options.map((option, idx) => {
                const isSelected = selectedOption === option;
                const isCorrectOption =
                  option === currentQuestion.correctContinuation;
                const answered = selectedOption !== null;

                let btnStyle =
                  "border-stone-200 bg-white text-stone-900 hover:border-emerald-400 hover:bg-emerald-50";
                if (answered) {
                  if (isCorrectOption) {
                    btnStyle =
                      "border-emerald-500 bg-emerald-50 text-emerald-950";
                  } else if (isSelected) {
                    btnStyle = "border-rose-400 bg-rose-50 text-rose-900";
                  } else {
                    btnStyle = "border-stone-200 bg-stone-50 text-stone-400";
                  }
                }

                return (
                  <button
                    key={`${currentQuestion.ayat.nomorAyat}-${idx}`}
                    type="button"
                    disabled={answered}
                    onClick={() => handleChooseOption(option)}
                    dir="rtl"
                    className={`w-full rounded-xl border-2 px-4 py-3 text-right font-arabic text-2xl transition ${btnStyle}`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          </div>

          {selectedOption !== null && (
            <div
              className={`rounded-xl border p-4 text-sm ${
                selectedOption === currentQuestion.correctContinuation
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "border-rose-200 bg-rose-50 text-rose-900"
              }`}
            >
              {selectedOption === currentQuestion.correctContinuation ? (
                <p className="font-bold">Benar! (+10 poin)</p>
              ) : (
                <div className="space-y-1">
                  <p className="font-bold">Belum tepat (-5 poin).</p>
                  <p className="text-xs">Jawaban yang benar:</p>
                  <p
                    dir="rtl"
                    className="font-arabic text-xl text-emerald-900"
                  >
                    {currentQuestion.ayat.teksArab}
                  </p>
                </div>
              )}

              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={handleNext}
                  className="rounded-xl bg-emerald-700 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
                >
                  {currentIndex + 1 < questions.length
                    ? "Ayat Berikutnya →"
                    : "Lihat Hasil →"}
                </button>
              </div>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
