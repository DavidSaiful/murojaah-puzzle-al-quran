"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import ayatData from "@/data/ayat.json";
import AyatTajwid from "@/components/AyatTajwid";
import PlaybackSpeedControl from "@/components/PlaybackSpeedControl";
import SurahPlayer from "@/components/SurahPlayer";
import {
  claimAudioFocus,
  getStoredPlaybackSpeed,
  type PlaybackSpeed,
  releaseAudioFocus,
  saveStoredPlaybackSpeed,
} from "@/lib/audioManager";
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
  isFinal?: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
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

interface AyatCorrectionItem {
  nomorAyat: number;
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

  const [currentIndex, setCurrentIndex] = useState(0);
  const [tajwidEnabled, setTajwidEnabled] = useState(true);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [stopPlayerSignal, setStopPlayerSignal] = useState(0);
  const [ayatSpeed, setAyatSpeed] = useState<PlaybackSpeed>(() =>
    getStoredPlaybackSpeed()
  );
  const tilawahAudioRef = useRef<HTMLAudioElement | null>(null);

  // Single surah recording state
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedTimestamp, setRecordedTimestamp] = useState<number | null>(
    null
  );
  const [recordError, setRecordError] = useState<string | null>(null);

  // Telegram state
  const [telegramStatus, setTelegramStatus] = useState<
    "idle" | "sending" | "sent" | "error"
  >("idle");
  const [telegramMessage, setTelegramMessage] = useState<string | null>(null);

  // Auto-correction & manual fallback state
  const [speechSupported, setSpeechSupported] = useState(false);
  const [speechLang, setSpeechLang] = useState<"ar-SA" | "id-ID">("ar-SA");
  const [isListening, setIsListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [isCorrecting, setIsCorrecting] = useState(false);
  const [detectedText, setDetectedText] = useState("");
  const [manualText, setManualText] = useState("");
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [results, setResults] = useState<AyatCorrectionItem[]>([]);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordedBlobRef = useRef<Blob | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const sessionStartRef = useRef<number>(Date.now());
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const isRecordingRef = useRef<boolean>(false);
  const finalTranscriptRef = useRef<string>("");
  const interimTranscriptRef = useRef<string>("");
  const recorderPanelRef = useRef<HTMLDivElement | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage((prev) => (prev === msg ? null : prev)), 3500);
  };

  const handleRecordNow = () => {
    recorderPanelRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
    if (!isRecording) {
      void startSurahRecording(false);
      showToast("Perekaman dimulai — silakan baca surah.");
    }
  };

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

  const stopRecognition = () => {
    isRecordingRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  };

  const clearRecording = () => {
    isRecordingRef.current = false;
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
    }
    stopTracksAndTimer();
    stopRecognition();
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    recordedBlobRef.current = null;
    finalTranscriptRef.current = "";
    interimTranscriptRef.current = "";
    setLiveTranscript("");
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
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetSurah = (surahName: string) => {
    setSelectedSurah(surahName);
    setCurrentIndex(0);
    setResults([]);
    setIsCorrecting(false);
    setDetectedText("");
    setManualText("");
    setSpeechNotice(null);
    setSyncNotice(null);
    if (tilawahAudioRef.current) {
      tilawahAudioRef.current.pause();
      tilawahAudioRef.current.currentTime = 0;
    }
    setIsPlayingAudio(false);
    clearRecording();
  };

  const currentAyat = ayatList[currentIndex];

  useEffect(() => {
    if (tilawahAudioRef.current) {
      tilawahAudioRef.current.pause();
      tilawahAudioRef.current.currentTime = 0;
    }
    setIsPlayingAudio(false);
  }, [currentIndex]);

  const handleToggleAudio = async () => {
    const audio = tilawahAudioRef.current;
    if (!audio) return;
    if (audio.paused) {
      setStopPlayerSignal((prev) => prev + 1);
      try {
        await audio.play();
      } catch {
        setIsPlayingAudio(false);
      }
    } else {
      audio.pause();
    }
  };

  const saveScoreAndSession = async (
    items: AyatCorrectionItem[],
    waktuDetik: number
  ) => {
    const benarCount = items.filter((r) => r.isBenar).length;
    const salahCount = items.filter((r) => !r.isBenar).length;
    const sessionScore = hitungPoinSambung({
      benar: benarCount,
      salah: salahCount,
    });
    const bintang = hitungBintangSambung(salahCount);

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
            ayat: items.length,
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
      } else {
        setSyncNotice(null);
      }
    } catch {
      setSyncNotice("Disimpan ke penyimpanan lokal (gagal terhubung ke Drive).");
    }
  };

  const evaluateAllAyat = async (
    spokenText: string,
    mode: "arab" | "latin"
  ) => {
    const evaluated: AyatCorrectionItem[] = ayatList.map((ayat) => {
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

      return {
        nomorAyat: ayat.nomorAyat,
        evaluation,
        isBenar,
      };
    });

    setResults(evaluated);
    setDetectedText(spokenText);

    const waktuDetik = Math.max(
      1,
      Math.round((Date.now() - sessionStartRef.current) / 1000)
    );
    await saveScoreAndSession(evaluated, waktuDetik);
  };

  const startLiveSpeechCapture = () => {
    finalTranscriptRef.current = "";
    interimTranscriptRef.current = "";
    setLiveTranscript("");

    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) return;

    const launchRecognition = () => {
      try {
        const recognition = new SpeechCtor();
        recognition.lang = speechLang;
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;

        recognition.onresult = (event: SpeechRecognitionEventLike) => {
          let sessionFinal = "";
          let sessionInterim = "";

          for (let i = 0; i < event.results.length; i++) {
            const res = event.results[i];
            const text = res?.[0]?.transcript ?? "";
            if (!text) continue;
            if (res.isFinal) {
              sessionFinal += ` ${text}`;
            } else {
              sessionInterim += ` ${text}`;
            }
          }

          if (sessionFinal.trim()) {
            const base = finalTranscriptRef.current;
            finalTranscriptRef.current = base
              ? `${base} ${sessionFinal.trim()}`
              : sessionFinal.trim();
          }
          interimTranscriptRef.current = sessionInterim.trim();

          const combined = [
            finalTranscriptRef.current,
            interimTranscriptRef.current,
          ]
            .filter(Boolean)
            .join(" ");
          setLiveTranscript(combined);
        };

        recognition.onerror = () => {
          setIsListening(false);
        };

        recognition.onend = () => {
          if (isRecordingRef.current) {
            launchRecognition();
          } else {
            setIsListening(false);
          }
        };

        recognitionRef.current = recognition;
        setIsListening(true);
        recognition.start();
      } catch {
        setIsListening(false);
      }
    };

    launchRecognition();
  };

  const startSurahRecording = async (advanceFromIntro = false) => {
    setRecordError(null);
    setSpeechNotice(null);
    setTelegramStatus("idle");
    setTelegramMessage(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setRecordError("Browser Anda tidak mendukung perekaman mikrofon.");
      return;
    }

    try {
      clearRecording();
      setResults([]);
      setDetectedText("");

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e: BlobEvent) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        isRecordingRef.current = false;
        stopTracksAndTimer();
        stopRecognition();
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;
        recordedBlobRef.current = blob;
        setRecordedUrl(url);
        setRecordedTimestamp(Date.now());
        setIsRecording(false);

        setIsCorrecting(true);
        setTimeout(() => {
          const captured = [
            finalTranscriptRef.current,
            interimTranscriptRef.current,
          ]
            .filter(Boolean)
            .join(" ")
            .trim();
          const hasSpeechApi = getSpeechRecognitionCtor() !== null;

          if (!hasSpeechApi) {
            setSpeechNotice(
              "Koreksi otomatis tidak tersedia di browser ini. Gunakan mode koreksi manual di bawah."
            );
            setIsCorrecting(false);
            return;
          }

          if (!captured) {
            setSpeechNotice(
              "Suara tidak terdeteksi oleh pengenalan suara otomatis. Gunakan mode koreksi manual di bawah."
            );
            setIsCorrecting(false);
            return;
          }

          void evaluateAllAyat(
            captured,
            speechLang === "ar-SA" ? "arab" : "latin"
          ).finally(() => {
            setIsCorrecting(false);
          });
        }, 400);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      isRecordingRef.current = true;
      sessionStartRef.current = Date.now();
      setElapsedSeconds(0);
      setIsRecording(true);
      startLiveSpeechCapture();

      timerRef.current = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);

      if (advanceFromIntro && ayatList.length > 1 && currentIndex === 0) {
        setCurrentIndex(1);
      }
    } catch (err) {
      stopTracksAndTimer();
      stopRecognition();
      setIsRecording(false);
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        setRecordError(
          "Izin mikrofon ditolak. Aktifkan izin mikrofon di browser Anda."
        );
      } else {
        setRecordError("Gagal memulai perekaman surah.");
      }
    }
  };

  const handleStopRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
  };

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!manualText.trim()) return;
    setIsCorrecting(true);
    setSpeechNotice(null);
    try {
      await evaluateAllAyat(manualText.trim(), "latin");
    } finally {
      setIsCorrecting(false);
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
      formData.append("score", String(totalPoin));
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

  const benarCount = results.filter((r) => r.isBenar).length;
  const salahCount = results.filter((r) => !r.isBenar).length;
  const avgScore =
    results.length > 0
      ? Math.round(
          results.reduce((sum, r) => sum + r.evaluation.scorePercent, 0) /
            results.length
        )
      : 0;
  const totalPoin =
    results.length > 0
      ? hitungPoinSambung({ benar: benarCount, salah: salahCount })
      : 0;
  const totalStars =
    results.length > 0 ? hitungBintangSambung(salahCount) : 1;

  const downloadFileName = `rekaman_sambung_${selectedSurah
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")}_${recordedTimestamp ?? Date.now()}.webm`;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <section className="rounded-2xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 p-5 sm:p-6 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-50">
              Mode Sambung Ayat
            </span>
            <h1 className="mt-2 text-xl sm:text-2xl font-bold tracking-tight">
              {formatSurahLabel(selectedSurah)} &mdash; {ayatList.length} Ayat
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-emerald-50/90">
              Rekam satu surah penuh sambil menyambung ayat demi ayat. Setelah
              berhenti, koreksi otomatis langsung menilai seluruh ayat.
            </p>
          </div>
          <Link
            href="/"
            className="rounded-xl bg-white/15 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition hover:bg-white/25"
          >
            &larr; Dashboard
          </Link>
        </div>
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="flex-1">
            <label
              htmlFor="sambung-surah-select"
              className="block text-xs font-semibold uppercase tracking-wider text-stone-500"
            >
              Pilih Surah
            </label>
            <select
              id="sambung-surah-select"
              value={selectedSurah}
              onChange={(e) => resetSurah(e.target.value)}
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
                disabled={isRecording}
                className="mt-1 w-full sm:w-auto rounded-xl border border-stone-300 bg-stone-50 px-3 py-2.5 text-sm font-semibold text-stone-800"
              >
                <option value="ar-SA">Bahasa Arab (ar-SA)</option>
                <option value="id-ID">Latin / Indonesia (id-ID)</option>
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={() => setTajwidEnabled((prev) => !prev)}
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition ${
              tajwidEnabled
                ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                : "border-stone-300 bg-white text-stone-600"
            }`}
          >
            Warna Tajwid: {tajwidEnabled ? "Aktif" : "Nonaktif"}
          </button>
        </div>

        <SurahPlayer
          surahName={selectedSurah}
          ayatList={ayatList}
          externalStopSignal={stopPlayerSignal}
          onPlayStart={() => {
            if (tilawahAudioRef.current && !tilawahAudioRef.current.paused) {
              tilawahAudioRef.current.pause();
            }
          }}
        />

        <div
          ref={recorderPanelRef}
          className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Rekam Bacaan Surah
              </p>
              <p className="text-xs text-stone-600">
                Satu rekaman penuh untuk Surah {selectedSurah}.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isRecording && (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-800">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" />
                    Merekam... ({formatDuration(elapsedSeconds)})
                  </span>
                  {isListening && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-800">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-sky-600" />
                      Mendengarkan...
                    </span>
                  )}
                </>
              )}

              {isRecording ? (
                <button
                  type="button"
                  onClick={handleStopRecording}
                  className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700"
                >
                  Berhenti
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startSurahRecording(false)}
                  className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
                >
                  Rekam Bacaan
                </button>
              )}
            </div>
          </div>

          {isRecording && (
            <div className="rounded-xl border border-sky-200 bg-white p-3 space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-700">
                Transkrip Sementara
              </p>
              <p
                dir={speechLang === "ar-SA" ? "rtl" : "ltr"}
                className="text-sm text-stone-700 min-h-[1.5rem]"
              >
                {liveTranscript ||
                  (speechSupported
                    ? "Menunggu suara Anda..."
                    : "Pengenalan suara otomatis tidak didukung di browser ini.")}
              </p>
            </div>
          )}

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

        {isCorrecting && (
          <div className="flex items-center gap-2.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-semibold text-sky-900">
            <span className="h-2.5 w-2.5 animate-ping rounded-full bg-sky-600" />
            Mengoreksi bacaan...
          </div>
        )}

        {speechNotice && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
            {speechNotice}
          </p>
        )}
      </section>

      {currentAyat && (
        <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
            <span className="inline-flex h-8 items-center rounded-full bg-emerald-700 px-3 text-xs font-bold text-white">
              Ayat {currentAyat.nomorAyat} dari {ayatList.length}
            </span>

            {currentAyat.audioUrl && (
              <div className="flex flex-wrap items-center gap-2">
                <audio
                  ref={tilawahAudioRef}
                  src={currentAyat.audioUrl}
                  preload="none"
                  onLoadedMetadata={() => {
                    if (tilawahAudioRef.current) {
                      tilawahAudioRef.current.playbackRate = ayatSpeed;
                    }
                  }}
                  onPlay={() => {
                    if (tilawahAudioRef.current) {
                      tilawahAudioRef.current.playbackRate = ayatSpeed;
                    }
                    claimAudioFocus(() => {
                      tilawahAudioRef.current?.pause();
                    });
                    setIsPlayingAudio(true);
                  }}
                  onPause={() => setIsPlayingAudio(false)}
                  onEnded={() => {
                    setIsPlayingAudio(false);
                    releaseAudioFocus(() => {
                      tilawahAudioRef.current?.pause();
                    });
                  }}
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
                <PlaybackSpeedControl
                  speed={ayatSpeed}
                  onChange={(nextSpeed) => {
                    setAyatSpeed(nextSpeed);
                    saveStoredPlaybackSpeed(nextSpeed);
                    if (tilawahAudioRef.current) {
                      tilawahAudioRef.current.playbackRate = nextSpeed;
                    }
                  }}
                  compact
                />
              </div>
            )}
          </div>

          <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-4 sm:p-5 space-y-2">
            <AyatTajwid
              teksArab={currentAyat.teksArab}
              surah={currentAyat.surah}
              nomorAyat={currentAyat.nomorAyat}
              enabled={tajwidEnabled}
              showLegend={tajwidEnabled}
              onRecordNow={handleRecordNow}
              className="text-2xl sm:text-3xl leading-loose text-emerald-950 text-right"
            />
            <p className="text-sm font-medium italic text-emerald-800">
              {currentAyat.teksLatin}
            </p>
            <p className="text-xs sm:text-sm text-stone-700">
              &ldquo;{currentAyat.arti}&rdquo;
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
              disabled={currentIndex === 0}
              className="rounded-xl border border-stone-300 px-3.5 py-2 text-xs sm:text-sm font-semibold text-stone-700 transition hover:bg-stone-100 disabled:opacity-40"
            >
              &larr; Sebelumnya
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {!isRecording && currentIndex === 0 && (
                <button
                  type="button"
                  onClick={() => void startSurahRecording(true)}
                  className="rounded-xl bg-emerald-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition hover:bg-emerald-800"
                >
                  Lanjut &amp; Rekam &rarr;
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  setCurrentIndex((prev) =>
                    prev + 1 < ayatList.length ? prev + 1 : 0
                  )
                }
                className="rounded-xl border border-emerald-700 bg-emerald-50 px-4 py-2 text-xs sm:text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
              >
                {currentIndex + 1 < ayatList.length
                  ? "Ayat Berikutnya →"
                  : "Kembali ke Ayat 1"}
              </button>
            </div>
          </div>
        </section>
      )}

      {results.length > 0 && (
        <section className="rounded-2xl border border-emerald-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
            <div>
              <h2 className="text-lg font-bold text-stone-900">
                Hasil Koreksi Surah {selectedSurah}
              </h2>
              {detectedText && (
                <p className="mt-0.5 text-xs text-stone-500 line-clamp-2">
                  Transkripsi: {detectedText}
                </p>
              )}
            </div>
            <span className="rounded-full bg-emerald-700 px-3.5 py-1 text-xs font-bold text-white">
              Rata-rata: {avgScore}%
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-emerald-50 p-3.5 text-center">
              <p className="text-[11px] font-semibold uppercase text-emerald-700">
                Ayat Benar
              </p>
              <p className="mt-1 text-xl font-extrabold text-emerald-900">
                {benarCount} / {results.length}
              </p>
            </div>
            <div className="rounded-xl bg-sky-50 p-3.5 text-center">
              <p className="text-[11px] font-semibold uppercase text-sky-700">
                Rata-rata Skor
              </p>
              <p className="mt-1 text-xl font-extrabold text-sky-900">
                {avgScore}%
              </p>
            </div>
            <div className="rounded-xl bg-teal-50 p-3.5 text-center">
              <p className="text-[11px] font-semibold uppercase text-teal-700">
                Total Poin
              </p>
              <p className="mt-1 text-xl font-extrabold text-teal-900">
                {totalPoin}
              </p>
            </div>
            <div className="rounded-xl bg-amber-50 p-3.5 text-center">
              <p className="text-[11px] font-semibold uppercase text-amber-700">
                Bintang
              </p>
              <p className="mt-1 text-xl font-extrabold text-amber-600">
                {"★".repeat(totalStars)}
              </p>
            </div>
          </div>

          {syncNotice && (
            <p className="text-xs text-stone-500">{syncNotice}</p>
          )}

          <div className="space-y-3">
            {results.map((item) => (
              <div
                key={item.nomorAyat}
                className={`rounded-xl border p-4 space-y-1.5 ${
                  item.isBenar
                    ? "border-emerald-200 bg-emerald-50/50"
                    : "border-rose-200 bg-rose-50/50"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-stone-900">
                    Ayat {item.nomorAyat} &bull; {item.evaluation.feedback}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      item.isBenar
                        ? "bg-emerald-700 text-white"
                        : "bg-rose-600 text-white"
                    }`}
                  >
                    {item.evaluation.scorePercent}%
                  </span>
                </div>
                {item.evaluation.missedWords.length > 0 && (
                  <p className="text-xs text-rose-700">
                    Kata yang perlu diulang:{" "}
                    <span className="font-semibold">
                      {item.evaluation.missedWords.join(", ")}
                    </span>
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <form
        onSubmit={handleManualSubmit}
        className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 shadow-sm space-y-3"
      >
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
            Koreksi Manual Seluruh Surah
          </p>
          <p className="mt-0.5 text-xs text-stone-500">
            Tempel atau ketik bacaan Latin seluruh surah jika koreksi otomatis
            tidak tersedia di browser Anda.
          </p>
        </div>
        <textarea
          rows={3}
          value={manualText}
          onChange={(e) => setManualText(e.target.value)}
          placeholder="Ketik atau tempel bacaan Latin seluruh surah di sini..."
          className="w-full rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2.5 text-sm text-stone-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isCorrecting || !manualText.trim()}
            className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-stone-300"
          >
            Koreksi Manual Sekarang
          </button>
        </div>
      </form>

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-40 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
