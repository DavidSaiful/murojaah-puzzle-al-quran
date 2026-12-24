"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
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
  hitungBintangSambung,
  hitungPoinSambung,
} from "@/lib/sambungAyat";
import { formatSurahLabel, sortSurahsByMushaf } from "@/lib/surahOrder";
import {
  evaluateRecitation,
  RecitationEvaluation,
  saveTilawahHistory,
} from "@/lib/tilawah";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, "0");
  const secs = (totalSeconds % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

interface AyatCorrectionRecord {
  nomorAyat: number;
  spokenText: string;
  evaluation: RecitationEvaluation;
  isBenar: boolean;
}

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
    );
  }, [entries]);

  const [selectedSurah, setSelectedSurah] = useState<string>(
    surahOptions[0]?.nama ?? ""
  );

  const ayatList = useMemo(() => {
    return entries
      .filter((item) => item.surah === selectedSurah)
      .sort((a, b) => a.nomorAyat - b.nomorAyat);
  }, [entries, selectedSurah]);

  const [phase, setPhase] = useState<"intro" | "active" | "summary">("intro");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [records, setRecords] = useState<Record<number, AyatCorrectionRecord>>(
    {}
  );
  const [poinSesi, setPoinSesi] = useState(0);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Audio tilawah playback
  const tilawahAudioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  // Single surah recording state
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedTimestamp, setRecordedTimestamp] = useState<number | null>(
    null
  );
  const [recordError, setRecordError] = useState<string | null>(null);
  const [telegramStatus, setTelegramStatus] = useState<
    "idle" | "sending" | "sent" | "error"
  >("idle");
  const [telegramMessage, setTelegramMessage] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordedBlobRef = useRef<Blob | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const sessionStartRef = useRef<number>(Date.now());

  // Speech recognition & manual correction
  const [speechSupported, setSpeechSupported] = useState(false);
  const [speechLang, setSpeechLang] = useState<"ar-SA" | "id-ID">("ar-SA");
  const [isListening, setIsListening] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState("");
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    setSpeechSupported(getSpeechRecognitionCtor() !== null);
  }, []);

  const stopTracksAndTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  };

  const clearRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
    }
    stopTracksAndTimer();
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    recordedBlobRef.current = null;
    setRecordedUrl(null);
    setRecordedTimestamp(null);
    setIsRecording(false);
    setElapsedSeconds(0);
    setRecordError(null);
    setTelegramStatus("idle");
    setTelegramMessage(null);
  };

  useEffect(() => {
    return () => {
      clearRecording();
      stopListening();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetSurahState = (surahName: string) => {
    setSelectedSurah(surahName);
    setPhase("intro");
    setCurrentIndex(0);
    setRecords({});
    setPoinSesi(0);
    setSyncNotice(null);
    setManualInput("");
    setSpeechNotice(null);
    sessionStartRef.current = Date.now();
    if (tilawahAudioRef.current) {
      tilawahAudioRef.current.pause();
      tilawahAudioRef.current.currentTime = 0;
    }
    setIsPlayingAudio(false);
    clearRecording();
    stopListening();
  };

  const currentAyat = ayatList[currentIndex];

  useEffect(() => {
    if (tilawahAudioRef.current) {
      tilawahAudioRef.current.pause();
      tilawahAudioRef.current.currentTime = 0;
    }
    setIsPlayingAudio(false);
    setManualInput("");
    setSpeechNotice(null);
    stopListening();
  }, [currentIndex, phase]);

  const handleToggleAudio = async () => {
    const audio = tilawahAudioRef.current;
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

  const startSurahRecording = async (): Promise<boolean> => {
    setRecordError(null);
    setTelegramStatus("idle");
    setTelegramMessage(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setRecordError("Browser Anda tidak mendukung perekaman mikrofon.");
      return false;
    }

    try {
      clearRecording();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e: BlobEvent) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stopTracksAndTimer();
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;
        recordedBlobRef.current = blob;
        setRecordedUrl(url);
        setRecordedTimestamp(Date.now());
        setIsRecording(false);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setElapsedSeconds(0);
      setIsRecording(true);

      timerRef.current = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
      return true;
    } catch (err) {
      stopTracksAndTimer();
      setIsRecording(false);
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        setRecordError(
          "Izin mikrofon ditolak. Aktifkan izin mikrofon di browser Anda."
        );
      } else {
        setRecordError("Gagal memulai perekaman surah.");
      }
      return false;
    }
  };

  const stopSurahRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
  };

  const handleContinueAndRecord = async () => {
    if (tilawahAudioRef.current && !tilawahAudioRef.current.paused) {
      tilawahAudioRef.current.pause();
    }
    await startSurahRecording();
    sessionStartRef.current = Date.now();
    const nextIdx = ayatList.length > 1 ? 1 : 0;
    setCurrentIndex(nextIdx);
    setPhase("active");
  };

  const applyAyatEvaluation = (
    ayat: AyatEntry,
    spokenText: string,
    mode: "arab" | "latin"
  ) => {
    const evaluation = evaluateRecitation(
      spokenText,
      ayat.teksArab,
      ayat.teksLatin,
      mode
    );
    const isBenar = evaluation.scorePercent >= 50;

    saveTilawahHistory({
      surah: ayat.surah,
      nomorAyat: ayat.nomorAyat,
      mode,
      scorePercent: evaluation.scorePercent,
      feedback: evaluation.feedback,
      timestamp: new Date().toISOString(),
    });

    setRecords((prev) => {
      const updated = {
        ...prev,
        [ayat.nomorAyat]: {
          nomorAyat: ayat.nomorAyat,
          spokenText,
          evaluation,
          isBenar,
        },
      };
      const allRecs = Object.values(updated);
      const benarTotal = allRecs.filter((r) => r.isBenar).length;
      const salahTotal = allRecs.filter((r) => !r.isBenar).length;
      setPoinSesi(hitungPoinSambung({ benar: benarTotal, salah: salahTotal }));
      return updated;
    });
  };

  const handleSelesaiAyatSpeech = () => {
    if (!currentAyat) return;
    setSpeechNotice(null);

    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      setSpeechNotice(
        "Web Speech API tidak tersedia di browser ini. Gunakan Koreksi Manual di bawah untuk menilai ayat ini."
      );
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.lang = speechLang;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        const transcript = event.results?.[0]?.[0]?.transcript ?? "";
        applyAyatEvaluation(
          currentAyat,
          transcript,
          speechLang === "ar-SA" ? "arab" : "latin"
        );
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        setIsListening(false);
        if (event.error === "not-allowed") {
          setSpeechNotice(
            "Izin mikrofon ditolak untuk pengenalan suara. Gunakan Koreksi Manual di bawah."
          );
        } else {
          setSpeechNotice(
            "Pengenalan suara tidak menangkap bacaan. Coba tekan Selesai Ayat lagi atau gunakan Koreksi Manual."
          );
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      setSpeechNotice(
        "Gagal mengaktifkan Web Speech API. Gunakan Koreksi Manual di bawah."
      );
    }
  };

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!currentAyat || !manualInput.trim()) return;
    applyAyatEvaluation(currentAyat, manualInput.trim(), "latin");
  };

  const finalizeSession = async () => {
    stopListening();
    if (isRecording) {
      stopSurahRecording();
    }

    const recordList = Object.values(records);
    const benarCount = recordList.filter((r) => r.isBenar).length;
    const salahCount = recordList.filter((r) => !r.isBenar).length;
    const sessionScore = hitungPoinSambung({
      benar: benarCount,
      salah: salahCount,
    });
    const bintang = hitungBintangSambung(salahCount);
    const waktuDetik = Math.max(
      1,
      Math.round((Date.now() - sessionStartRef.current) / 1000)
    );

    const profile = getStoredUserProfile();
    const fallback = getStoredRewardFallback();

    let prevTotalScore = fallback.totalScore;
    let prevStreak = fallback.streak;
    let prevSesiSelesai = fallback.sesiSelesai;

    try {
      const res = await fetch(
        `/api/score?userId=${encodeURIComponent(profile.userId)}`
      );
      if (res.ok) {
        const json = (await res.json()) as {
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
    const newStreak = updateStreak(prevStreak, salahCount === 0);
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
        setSyncNotice(
          "Disimpan ke penyimpanan lokal (Google Drive belum aktif)."
        );
      }
    } catch {
      setSyncNotice("Disimpan ke penyimpanan lokal (gagal terhubung ke Drive).");
    }

    setPhase("summary");
  };

  const handleNextAyat = () => {
    if (currentIndex + 1 < ayatList.length) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      void finalizeSession();
    }
  };

  const handleSendToTelegram = async () => {
    const blob = recordedBlobRef.current;
    if (!blob) return;

    setTelegramStatus("sending");
    setTelegramMessage("Mengirim ke Telegram...");

    try {
      const profile = getStoredUserProfile();
      const ts = recordedTimestamp ?? Date.now();
      const formData = new FormData();
      formData.append("file", blob, "sambung_ayat.webm");
      formData.append("userId", profile.userId);
      formData.append("userName", profile.name);
      formData.append("surah", selectedSurah);
      formData.append("ayat", `1-${ayatList.length}`);
      formData.append("timestamp", String(ts));
      formData.append("score", String(poinSesi));
      formData.append("sendTelegram", "true");

      const res = await fetch("/api/recording", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json().catch(() => ({}))) as {
        telegramSent?: boolean;
        error?: string;
      };

      if (data.telegramSent) {
        setTelegramStatus("sent");
        setTelegramMessage("Terkirim ke Telegram");
      } else {
        setTelegramStatus("error");
        setTelegramMessage(
          data.error || "Pengiriman ke Telegram belum aktif atau gagal."
        );
      }
    } catch {
      setTelegramStatus("error");
      setTelegramMessage("Gagal mengirim rekaman ke Telegram.");
    }
  };

  const recordValues = Object.values(records);
  const benarTotal = recordValues.filter((r) => r.isBenar).length;
  const salahTotal = recordValues.filter((r) => !r.isBenar).length;
  const avgPercent =
    recordValues.length > 0
      ? Math.round(
          recordValues.reduce((s, r) => s + r.evaluation.scorePercent, 0) /
            recordValues.length
        )
      : 0;
  const finalScore = hitungPoinSambung({
    benar: benarTotal,
    salah: salahTotal,
  });
  const finalStars = hitungBintangSambung(salahTotal);

  const currentRecord = currentAyat ? records[currentAyat.nomorAyat] : undefined;
  const downloadFileName = `rekaman_sambung_${selectedSurah
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")}_${recordedTimestamp ?? Date.now()}.webm`;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="rounded-2xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 p-6 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-50">
              Mode Sambung Ayat
            </span>
            <h1 className="mt-2 text-2xl font-bold tracking-tight">
              {formatSurahLabel(selectedSurah)} &mdash; {ayatList.length} Ayat
            </h1>
            <p className="mt-1 text-sm text-emerald-50/90">
              Dengarkan ayat pertama, tekan &ldquo;Lanjut &amp; Rekam&rdquo;,
              lalu sambung bacaan ayat demi ayat dalam satu rekaman surah.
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

      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex-1 min-w-[220px]">
            <label
              htmlFor="sambung-surah-select"
              className="block text-xs font-semibold uppercase tracking-wider text-stone-500"
            >
              Pilih Surah
            </label>
            <select
              id="sambung-surah-select"
              value={selectedSurah}
              onChange={(e) => resetSurahState(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2.5 text-sm font-semibold text-stone-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            >
              {surahOptions.map((item) => (
                <option key={item.nama} value={item.nama}>
                  {formatSurahLabel(item.nama)} ({item.jumlahAyat} Ayat)
                </option>
              ))}
            </select>
          </div>

          {speechSupported && (
            <div>
              <label
                htmlFor="sambung-speech-lang"
                className="block text-xs font-semibold uppercase tracking-wider text-stone-500"
              >
                Bahasa Koreksi
              </label>
              <select
                id="sambung-speech-lang"
                value={speechLang}
                onChange={(e) =>
                  setSpeechLang(e.target.value as "ar-SA" | "id-ID")
                }
                className="mt-1 rounded-xl border border-stone-300 bg-stone-50 px-3 py-2.5 text-sm font-semibold text-stone-800"
              >
                <option value="ar-SA">Bahasa Arab (ar-SA)</option>
                <option value="id-ID">Latin / Indonesia (id-ID)</option>
              </select>
            </div>
          )}

          <div className="rounded-xl bg-emerald-50 px-4 py-2 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
              Poin
            </p>
            <p className="text-lg font-extrabold text-emerald-900">
              {phase === "summary" ? finalScore : poinSesi}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Rekaman Surah Penuh
              </p>
              <p className="text-xs text-stone-600">
                Satu rekaman berlaku untuk seluruh ayat Surah {selectedSurah}.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {isRecording && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-800">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" />
                  Merekam... ({formatDuration(elapsedSeconds)})
                </span>
              )}

              {isRecording ? (
                <button
                  type="button"
                  onClick={stopSurahRecording}
                  className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700"
                >
                  Hentikan
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startSurahRecording()}
                  className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
                >
                  Rekam Bacaan
                </button>
              )}
            </div>
          </div>

          {recordError && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800">
              {recordError}
            </p>
          )}

          {recordedUrl && (
            <div className="space-y-2.5 rounded-xl border border-stone-200 bg-white p-3.5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <audio
                  controls
                  src={recordedUrl}
                  className="w-full sm:max-w-sm"
                />
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <a
                    href={recordedUrl}
                    download={downloadFileName}
                    className="inline-flex items-center justify-center rounded-xl bg-emerald-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition hover:bg-emerald-800"
                  >
                    Unduh Rekaman
                  </a>
                  <button
                    type="button"
                    onClick={handleSendToTelegram}
                    disabled={telegramStatus === "sending"}
                    className="inline-flex items-center justify-center rounded-xl bg-sky-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {telegramStatus === "sending"
                      ? "Mengirim..."
                      : "Kirim ke Telegram"}
                  </button>
                </div>
              </div>
              {telegramMessage && (
                <p
                  className={`text-xs font-semibold ${
                    telegramStatus === "sent"
                      ? "text-emerald-700"
                      : telegramStatus === "error"
                        ? "text-amber-700"
                        : "text-sky-700"
                  }`}
                >
                  {telegramMessage}
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {phase === "intro" && currentAyat && (
        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3">
            <span className="inline-flex h-8 items-center rounded-full bg-emerald-700 px-3 text-xs font-bold text-white">
              Ayat Pembuka &bull; Ayat {currentAyat.nomorAyat}
            </span>

            {currentAyat.audioUrl && (
              <div>
                <audio
                  ref={tilawahAudioRef}
                  src={currentAyat.audioUrl}
                  preload="none"
                  onPlay={() => setIsPlayingAudio(true)}
                  onPause={() => setIsPlayingAudio(false)}
                  onEnded={() => setIsPlayingAudio(false)}
                />
                <button
                  type="button"
                  onClick={handleToggleAudio}
                  className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
                >
                  {isPlayingAudio
                    ? "❚❚ Jeda Audio Tilawah"
                    : "▶ Putar Audio Tilawah"}
                </button>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-5 space-y-2">
            <p
              dir="rtl"
              className="font-arabic text-3xl leading-loose text-emerald-950 text-right"
            >
              {currentAyat.teksArab}
            </p>
            <p className="text-sm font-medium italic text-emerald-800">
              {currentAyat.teksLatin}
            </p>
            <p className="text-sm text-stone-700">
              &ldquo;{currentAyat.arti}&rdquo;
            </p>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void handleContinueAndRecord()}
              className="rounded-xl bg-emerald-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800"
            >
              Lanjut &amp; Rekam &rarr;
            </button>
          </div>
        </section>
      )}

      {phase === "active" && currentAyat && (
        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3">
            <span className="inline-flex h-8 items-center rounded-full bg-emerald-700 px-3 text-xs font-bold text-white">
              Ayat {currentAyat.nomorAyat} dari {ayatList.length}
            </span>

            {currentAyat.audioUrl && (
              <div>
                <audio
                  ref={tilawahAudioRef}
                  src={currentAyat.audioUrl}
                  preload="none"
                  onPlay={() => setIsPlayingAudio(true)}
                  onPause={() => setIsPlayingAudio(false)}
                  onEnded={() => setIsPlayingAudio(false)}
                />
                <button
                  type="button"
                  onClick={handleToggleAudio}
                  className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
                >
                  {isPlayingAudio
                    ? "❚❚ Jeda Audio Tilawah"
                    : "▶ Putar Audio Tilawah"}
                </button>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-5 space-y-2 max-h-[40vh] overflow-y-auto">
            <p
              dir="rtl"
              className="font-arabic text-3xl leading-loose text-emerald-950 text-right"
            >
              {currentAyat.teksArab}
            </p>
            <p className="text-sm font-medium italic text-emerald-800">
              {currentAyat.teksLatin}
            </p>
            <p className="text-sm text-stone-700">
              &ldquo;{currentAyat.arti}&rdquo;
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleSelesaiAyatSpeech}
              className="rounded-xl border border-sky-600 bg-sky-50 px-4 py-2.5 text-sm font-semibold text-sky-800 transition hover:bg-sky-100"
            >
              {isListening
                ? "Mendengarkan... (Klik untuk Selesai)"
                : "Selesai Ayat (Koreksi Suara)"}
            </button>

            <button
              type="button"
              onClick={handleNextAyat}
              className="ml-auto rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
            >
              {currentIndex + 1 < ayatList.length
                ? "Ayat Berikutnya →"
                : "Selesaikan Surah →"}
            </button>
          </div>

          {speechNotice && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
              {speechNotice}
            </p>
          )}

          {currentRecord && (
            <div
              className={`rounded-xl border p-4 space-y-2 ${
                currentRecord.isBenar
                  ? "border-emerald-200 bg-emerald-50/70"
                  : "border-rose-200 bg-rose-50/70"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-stone-900">
                  {currentRecord.isBenar
                    ? "Penyambungan Benar (+10 poin)"
                    : "Perlu Diulang (-5 poin)"}{" "}
                  &bull; {currentRecord.evaluation.feedback}
                </span>
                <span className="rounded-full bg-emerald-700 px-3 py-0.5 text-xs font-bold text-white">
                  {currentRecord.evaluation.scorePercent}%
                </span>
              </div>
              {currentRecord.spokenText && (
                <p className="text-xs text-stone-600">
                  Teks terdeteksi:{" "}
                  <span className="font-medium text-stone-800">
                    {currentRecord.spokenText}
                  </span>
                </p>
              )}
              {currentRecord.evaluation.missedWords.length > 0 && (
                <p className="text-xs text-rose-700">
                  Kata yang perlu diulang:{" "}
                  <span className="font-semibold">
                    {currentRecord.evaluation.missedWords.join(", ")}
                  </span>
                </p>
              )}
              <p className="text-[11px] text-stone-500">
                {currentRecord.evaluation.disclaimer}
              </p>
            </div>
          )}

          <form
            onSubmit={handleManualSubmit}
            className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 space-y-2"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              Koreksi Manual{" "}
              {!speechSupported
                ? "(Web Speech API tidak tersedia)"
                : "(Alternatif)"}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="Ketik atau tempel bacaan Latin ayat ini..."
                className="flex-1 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 transition hover:bg-stone-100"
              >
                Periksa Ayat
              </button>
            </div>
          </form>
        </section>
      )}

      {phase === "summary" && (
        <section className="rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm space-y-6">
          <div>
            <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-2xl font-bold text-emerald-700">
              ✓
            </span>
            <h2 className="mt-3 text-2xl font-bold text-stone-900">
              Sambung Ayat Selesai!
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              {formatSurahLabel(selectedSurah)} &bull; {recordValues.length} /{" "}
              {ayatList.length} ayat terkoreksi
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-emerald-50 p-4">
              <p className="text-xs font-semibold uppercase text-emerald-700">
                Ayat Benar
              </p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-900">
                {benarTotal}
              </p>
            </div>
            <div className="rounded-xl bg-sky-50 p-4">
              <p className="text-xs font-semibold uppercase text-sky-700">
                Rata-rata Cocok
              </p>
              <p className="mt-1 text-2xl font-extrabold text-sky-900">
                {avgPercent}%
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

          {syncNotice && (
            <p className="text-xs text-stone-500">{syncNotice}</p>
          )}

          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => resetSurahState(selectedSurah)}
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
      )}
    </div>
  );
}
