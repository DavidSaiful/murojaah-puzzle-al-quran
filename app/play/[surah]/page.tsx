"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import ayatData from "@/data/ayat.json";
import AyatRecorder from "@/components/AyatRecorder";
import AyatTajwid from "@/components/AyatTajwid";
import SurahPlayer from "@/components/SurahPlayer";
import {
  getStoredRewardFallback,
  getStoredUserProfile,
  hitungBintang,
  hitungLencana,
  hitungPoin,
  saveStoredRewardFallback,
  updateStreak,
} from "@/lib/reward";

interface AyatEntry {
  surah: string;
  nomorAyat: number;
  teksArab: string;
  teksLatin: string;
  arti: string;
  audioUrl: string;
  potonganKata: string[];
}

interface WordToken {
  id: string;
  text: string;
}

function shuffleTokens(words: string[], nomorAyat: number): WordToken[] {
  const tokens: WordToken[] = words.map((text, index) => ({
    id: `${nomorAyat}-${index}-${text}`,
    text,
  }));

  if (tokens.length <= 1) return tokens;

  const shuffled = [...tokens];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const isSameOrder = shuffled.every((tok, idx) => tok.text === words[idx]);
  if (isSameOrder) {
    [shuffled[0], shuffled[shuffled.length - 1]] = [
      shuffled[shuffled.length - 1],
      shuffled[0],
    ];
  }

  return shuffled;
}

export default function PlaySurahPage() {
  const params = useParams<{ surah: string }>();
  const surahParam = decodeURIComponent(params?.surah ?? "").toLowerCase();

  const ayatList = useMemo(() => {
    const entries = ayatData as AyatEntry[];
    return entries
      .filter((item) => item.surah.toLowerCase() === surahParam)
      .sort((a, b) => a.nomorAyat - b.nomorAyat);
  }, [surahParam]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [availableTokens, setAvailableTokens] = useState<WordToken[]>([]);
  const [selectedTokens, setSelectedTokens] = useState<WordToken[]>([]);
  const [poinSesi, setPoinSesi] = useState(0);
  const [status, setStatus] = useState<"idle" | "correct" | "wrong">("idle");
  const [selesai, setSelesai] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showFullPlayer, setShowFullPlayer] = useState(false);
  const [stopPlayerSignal, setStopPlayerSignal] = useState(0);
  const [bonusAyatList, setBonusAyatList] = useState<number[]>([]);
  const [benarCount, setBenarCount] = useState(0);
  const [salahCount, setSalahCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [userProfile, setUserProfile] = useState({
    userId: "guest",
    name: "Peserta",
  });
  const [sessionSummary, setSessionSummary] = useState<{
    sessionScore: number;
    totalScore: number;
    bintang: 1 | 2 | 3;
    streak: number;
    badges: string[];
    waktuDetik: number;
    syncNotice: string | null;
  } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const sessionStartRef = useRef<number>(Date.now());
  const prevStatsRef = useRef<{
    totalScore: number;
    sesiSelesai: number;
  }>({ totalScore: 0, sesiSelesai: 0 });

  const recorderSectionRef = useRef<HTMLDivElement | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage((prev) => (prev === msg ? null : prev)), 3500);
  };

  const handleRecordNow = () => {
    recorderSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
    showToast("Silakan tekan tombol Rekam Bacaan di bawah untuk memulai.");
  };

  const currentAyat = ayatList[currentIndex];

  useEffect(() => {
    const profile = getStoredUserProfile();
    setUserProfile(profile);
    const fallback = getStoredRewardFallback();
    prevStatsRef.current = {
      totalScore: fallback.totalScore,
      sesiSelesai: fallback.sesiSelesai,
    };
    setStreak(fallback.streak);

    fetch(`/api/score?userId=${encodeURIComponent(profile.userId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          json: {
            data?: {
              totalScore?: number;
              streak?: number;
              sesiSelesai?: number;
            } | null;
          } | null
        ) => {
          if (json?.data) {
            prevStatsRef.current = {
              totalScore:
                typeof json.data.totalScore === "number"
                  ? json.data.totalScore
                  : fallback.totalScore,
              sesiSelesai:
                typeof json.data.sesiSelesai === "number"
                  ? json.data.sesiSelesai
                  : fallback.sesiSelesai,
            };
            if (typeof json.data.streak === "number") {
              setStreak(json.data.streak);
            }
          }
        }
      )
      .catch(() => {
        // use localStorage fallback
      });
  }, []);

  useEffect(() => {
    if (!currentAyat) return;
    setAvailableTokens(
      shuffleTokens(currentAyat.potonganKata, currentAyat.nomorAyat)
    );
    setSelectedTokens([]);
    setStatus("idle");
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
  }, [currentAyat]);

  if (ayatList.length === 0) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-xl font-bold text-stone-900">
          Surah tidak ditemukan
        </h1>
        <p className="mt-2 text-sm text-stone-600">
          Data surah yang Anda pilih belum tersedia di daftar statis.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center justify-center rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
        >
          Kembali ke Dashboard
        </Link>
      </div>
    );
  }

  const handleSelectToken = (token: WordToken) => {
    if (status === "correct") return;
    setAvailableTokens((prev) => prev.filter((item) => item.id !== token.id));
    setSelectedTokens((prev) => [...prev, token]);
    if (status === "wrong") setStatus("idle");
  };

  const handleDeselectToken = (token: WordToken) => {
    if (status === "correct") return;
    setSelectedTokens((prev) => prev.filter((item) => item.id !== token.id));
    setAvailableTokens((prev) => [...prev, token]);
    if (status === "wrong") setStatus("idle");
  };

  const handleResetAyat = () => {
    if (!currentAyat) return;
    setAvailableTokens(
      shuffleTokens(currentAyat.potonganKata, currentAyat.nomorAyat)
    );
    setSelectedTokens([]);
    setStatus("idle");
  };

  const handlePeriksa = () => {
    if (!currentAyat) return;
    const userAnswer = selectedTokens.map((t) => t.text).join(" ");
    const correctAnswer = currentAyat.potonganKata.join(" ");

    if (userAnswer === correctAnswer) {
      setStatus("correct");
      setPoinSesi((prev) => prev + 10);
      setBenarCount((prev) => prev + 1);
      setStreak((prev) => updateStreak(prev, true));
    } else {
      setStatus("wrong");
      setPoinSesi((prev) => prev - 5);
      setSalahCount((prev) => prev + 1);
      setStreak((prev) => updateStreak(prev, false));
    }
  };

  const finalizeSession = async () => {
    const waktuDetik = Math.max(
      1,
      Math.round((Date.now() - sessionStartRef.current) / 1000)
    );
    const rekamanValid = bonusAyatList.length > 0;
    const sessionScore = hitungPoin({
      benar: benarCount,
      salah: salahCount,
      waktuDetik,
      rekamanValid,
    });
    const bintang = hitungBintang(waktuDetik);
    const newTotalScore = prevStatsRef.current.totalScore + sessionScore;
    const newSesiSelesai = prevStatsRef.current.sesiSelesai + 1;
    const badges = hitungLencana({
      totalScore: newTotalScore,
      streak,
      sesiSelesai: newSesiSelesai,
    });

    prevStatsRef.current = {
      totalScore: newTotalScore,
      sesiSelesai: newSesiSelesai,
    };

    saveStoredRewardFallback({
      totalScore: newTotalScore,
      streak,
      badges,
      sesiSelesai: newSesiSelesai,
    });

    let syncNotice: string | null = null;
    try {
      const [scoreRes, sessionRes] = await Promise.all([
        fetch("/api/score", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: userProfile.userId,
            name: userProfile.name,
            totalScore: newTotalScore,
            streak,
            badges,
            sesiSelesai: newSesiSelesai,
            lastPlayed: new Date().toISOString(),
          }),
        }),
        fetch("/api/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: userProfile.userId,
            surah: ayatList[0].surah,
            ayat: ayatList.length,
            score: sessionScore,
            waktu: waktuDetik,
            bintang,
            benar: benarCount,
            salah: salahCount,
          }),
        }),
      ]);

      if (!scoreRes.ok || !sessionRes.ok) {
        syncNotice =
          "Disimpan ke penyimpanan lokal (sinkronisasi Google Drive belum aktif).";
      }
    } catch {
      syncNotice =
        "Disimpan ke penyimpanan lokal (sinkronisasi Google Drive gagal).";
    }

    setSessionSummary({
      sessionScore,
      totalScore: newTotalScore,
      bintang,
      streak,
      badges,
      waktuDetik,
      syncNotice,
    });
  };

  const handleNextAyat = () => {
    if (currentIndex + 1 < ayatList.length) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setSelesai(true);
      void finalizeSession();
    }
  };

  const handleRestartSurah = () => {
    setCurrentIndex(0);
    setPoinSesi(0);
    setBonusAyatList([]);
    setBenarCount(0);
    setSalahCount(0);
    setSessionSummary(null);
    sessionStartRef.current = Date.now();
    setSelesai(false);
  };

  const handleValidRecordingBonus = () => {
    if (!currentAyat || status !== "correct") return;
    if (bonusAyatList.includes(currentAyat.nomorAyat)) return;
    setBonusAyatList((prev) => [...prev, currentAyat.nomorAyat]);
    setPoinSesi((prev) => prev + 5);
  };

  const handleToggleAudio = async () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (audio.paused) {
      setStopPlayerSignal((prev) => prev + 1);
      try {
        await audio.play();
      } catch {
        setIsPlaying(false);
      }
    } else {
      audio.pause();
    }
  };

  if (selesai) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-2xl font-bold text-emerald-700">
          ✓
        </span>
        <h1 className="mt-4 text-2xl font-bold text-stone-900">
          Murojaah Selesai!
        </h1>
        <p className="mt-2 text-sm text-stone-600">
          Anda telah menyelesaikan seluruh ayat pada Surah{" "}
          <span className="font-semibold text-stone-800">
            {ayatList[0].surah}
          </span>
          .
        </p>

        <div className="mt-6 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-emerald-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Poin Sesi
              </p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-900">
                {sessionSummary?.sessionScore ?? poinSesi}
              </p>
            </div>
            <div className="rounded-xl bg-amber-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
                Bintang
              </p>
              <p className="mt-1 text-2xl font-extrabold text-amber-600">
                {"★".repeat(sessionSummary?.bintang ?? 1)}
              </p>
            </div>
            <div className="rounded-xl bg-teal-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                Streak
              </p>
              <p className="mt-1 text-2xl font-extrabold text-teal-900">
                {sessionSummary?.streak ?? streak}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-stone-600">
                Total Akumulasi Poin
              </span>
              <span className="font-extrabold text-emerald-900">
                {sessionSummary?.totalScore ?? poinSesi}
              </span>
            </div>

            {sessionSummary && sessionSummary.badges.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 border-t border-stone-200 pt-3">
                {sessionSummary.badges.map((badge) => (
                  <span
                    key={badge}
                    className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800"
                  >
                    {badge}
                  </span>
                ))}
              </div>
            )}

            {sessionSummary?.syncNotice && (
              <p className="mt-2 text-xs text-stone-500">
                {sessionSummary.syncNotice}
              </p>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={handleRestartSurah}
            className="rounded-xl border border-emerald-700 px-5 py-2.5 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-50"
          >
            Main Lagi
          </button>
          <Link
            href="/"
            className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
          >
            Kembali ke Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div>
          <Link
            href="/"
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            &larr; Kembali ke Dashboard
          </Link>
          <h1 className="mt-1 text-xl font-bold text-stone-900">
            Susun Kata &bull; Surah {currentAyat.surah}
          </h1>
          <p className="text-sm text-stone-500">
            Ayat {currentAyat.nomorAyat} dari {ayatList.length}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowFullPlayer((prev) => !prev)}
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
          >
            {showFullPlayer ? "Tutup Pemutar Surah" : "Putar Surah Penuh"}
          </button>

          <div className="rounded-xl bg-emerald-50 px-4 py-2.5 text-right">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Poin Sesi
            </p>
            <p className="text-2xl font-extrabold text-emerald-900">
              {poinSesi}
            </p>
          </div>
        </div>
      </div>

      {showFullPlayer && (
        <SurahPlayer
          surahName={currentAyat.surah}
          ayatList={ayatList}
          externalStopSignal={stopPlayerSignal}
          onPlayStart={() => {
            if (audioRef.current && !audioRef.current.paused) {
              audioRef.current.pause();
            }
          }}
        />
      )}

      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-6">
        <div className="rounded-xl bg-stone-50 p-4 border border-stone-100">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                Petunjuk Arti
              </p>
              <p className="mt-1 text-sm font-medium text-stone-700">
                &ldquo;{currentAyat.arti}&rdquo;
              </p>
              <p className="mt-1 text-xs italic text-stone-500">
                {currentAyat.teksLatin}
              </p>
            </div>

            {currentAyat.audioUrl && (
              <div className="shrink-0">
                <audio
                  ref={audioRef}
                  src={currentAyat.audioUrl}
                  preload="none"
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onEnded={() => setIsPlaying(false)}
                />
                <button
                  type="button"
                  onClick={handleToggleAudio}
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-2 text-sm font-semibold text-emerald-700 shadow-sm transition hover:bg-emerald-50"
                >
                  <span>{isPlaying ? "❚❚" : "▶"}</span>
                  <span>
                    {isPlaying ? "Jeda Audio Tilawah" : "Putar Audio Tilawah"}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">
            Susunan Jawaban Anda (kanan ke kiri)
          </p>
          <div
            dir="rtl"
            className={`min-h-[84px] flex flex-wrap items-center gap-2.5 rounded-xl border-2 border-dashed p-4 transition ${
              status === "correct"
                ? "border-emerald-400 bg-emerald-50/70"
                : status === "wrong"
                  ? "border-rose-400 bg-rose-50/70"
                  : "border-stone-300 bg-stone-50/50"
            }`}
          >
            {selectedTokens.length === 0 ? (
              <span className="text-sm text-stone-400" dir="ltr">
                Klik potongan kata di bawah untuk menyusun ayat...
              </span>
            ) : (
              selectedTokens.map((token) => (
                <button
                  key={token.id}
                  type="button"
                  onClick={() => handleDeselectToken(token)}
                  disabled={status === "correct"}
                  className="rounded-xl border border-emerald-300 bg-white px-4 py-2 font-arabic text-2xl text-stone-900 shadow-sm transition hover:border-rose-300 hover:bg-rose-50 disabled:cursor-default disabled:hover:border-emerald-300 disabled:hover:bg-white"
                >
                  {token.text}
                </button>
              ))
            )}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">
            Potongan Kata Tersedia
          </p>
          <div
            dir="rtl"
            className="flex min-h-[68px] flex-wrap items-center gap-2.5 rounded-xl bg-stone-100/70 p-4"
          >
            {availableTokens.length === 0 ? (
              <span className="text-sm text-stone-400" dir="ltr">
                Semua kata sudah dipilih.
              </span>
            ) : (
              availableTokens.map((token) => (
                <button
                  key={token.id}
                  type="button"
                  onClick={() => handleSelectToken(token)}
                  className="rounded-xl border border-stone-200 bg-white px-4 py-2 font-arabic text-2xl text-stone-800 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-400 hover:bg-emerald-50"
                >
                  {token.text}
                </button>
              ))
            )}
          </div>
        </div>

        {status === "correct" && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 space-y-2">
            <p className="font-bold">Benar! (+10 poin)</p>
            <AyatTajwid
              teksArab={currentAyat.teksArab}
              surah={currentAyat.surah}
              nomorAyat={currentAyat.nomorAyat}
              showLegend
              onRecordNow={handleRecordNow}
              className="mt-1 text-2xl text-emerald-900"
            />
            <p className="text-sm text-emerald-900/90">
              {currentAyat.arti}
            </p>
          </div>
        )}

        {status === "wrong" && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
            <p className="font-bold">Urutan belum tepat (-5 poin).</p>
            <p className="mt-0.5 text-rose-700">
              Klik kata pada kotak jawaban untuk mengembalikannya, lalu coba
              lagi.
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-100">
          <button
            type="button"
            onClick={handleResetAyat}
            disabled={status === "correct"}
            className="rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-100 disabled:opacity-40"
          >
            Acak Ulang
          </button>

          {status === "correct" ? (
            <button
              type="button"
              onClick={handleNextAyat}
              className="rounded-xl bg-emerald-700 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
            >
              {currentIndex + 1 < ayatList.length
                ? "Ayat Berikutnya"
                : "Lihat Hasil Sesi"}
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePeriksa}
              disabled={availableTokens.length > 0 || selectedTokens.length === 0}
              className="rounded-xl bg-emerald-700 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-stone-300"
            >
              Periksa Jawaban
            </button>
          )}
        </div>
      </div>

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-40 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg"
        >
          {toastMessage}
        </div>
      )}

      <div ref={recorderSectionRef}>
        <AyatRecorder
          surah={currentAyat.surah}
          nomorAyat={currentAyat.nomorAyat}
          isAnswerCorrect={status === "correct"}
          bonusClaimed={bonusAyatList.includes(currentAyat.nomorAyat)}
          onValidRecordingBonus={handleValidRecordingBonus}
        />
      </div>
    </div>
  );
}
