"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import ayatData from "@/data/ayat.json";
import {
  evaluateRecitation,
  RecitationEvaluation,
  saveTilawahHistory,
} from "@/lib/tilawah";

interface AyatEntry {
  surah: string;
  nomorAyat: number;
  teksArab: string;
  teksLatin: string;
  arti: string;
  audioUrl?: string;
  potonganKata: string[];
}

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

export default function TilawahPage() {
  const entries = ayatData as AyatEntry[];

  const surahOptions = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of entries) {
      map.set(item.surah, (map.get(item.surah) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([nama, jumlahAyat]) => ({
      nama,
      jumlahAyat,
    }));
  }, [entries]);

  const [selectedSurah, setSelectedSurah] = useState<string>(
    surahOptions[0]?.nama ?? ""
  );
  const [currentIndex, setCurrentIndex] = useState(0);

  // Audio tilawah playback
  const tilawahAudioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlayingTilawah, setIsPlayingTilawah] = useState(false);

  // MediaRecorder state
  const [isRecording, setIsRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const objectUrlRef = useRef<string | null>(null);

  // Speech recognition & correction state
  const [speechSupported, setSpeechSupported] = useState<boolean>(false);
  const [speechLang, setSpeechLang] = useState<"ar-SA" | "id-ID">("ar-SA");
  const [isListening, setIsListening] = useState(false);
  const [spokenTranscript, setSpokenTranscript] = useState("");
  const [manualInput, setManualInput] = useState("");
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<RecitationEvaluation | null>(
    null
  );
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const ayatList = useMemo(() => {
    return entries
      .filter((item) => item.surah === selectedSurah)
      .sort((a, b) => a.nomorAyat - b.nomorAyat);
  }, [entries, selectedSurah]);

  const currentAyat = ayatList[currentIndex];

  useEffect(() => {
    setSpeechSupported(getSpeechRecognitionCtor() !== null);
  }, []);

  const stopRecordingMedia = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsRecording(false);
  };

  const resetAyatState = () => {
    if (tilawahAudioRef.current) {
      tilawahAudioRef.current.pause();
      tilawahAudioRef.current.currentTime = 0;
    }
    setIsPlayingTilawah(false);
    stopRecordingMedia();
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setRecordedUrl(null);
    setRecordError(null);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    setSpokenTranscript("");
    setManualInput("");
    setSpeechNotice(null);
    setEvaluation(null);
  };

  useEffect(() => {
    resetAyatState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSurah, currentIndex]);

  useEffect(() => {
    return () => {
      stopRecordingMedia();
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const handleSelectSurah = (surahName: string) => {
    setSelectedSurah(surahName);
    setCurrentIndex(0);
  };

  const handleToggleTilawahAudio = async () => {
    const audio = tilawahAudioRef.current;
    if (!audio) return;
    if (audio.paused) {
      try {
        await audio.play();
      } catch {
        setIsPlayingTilawah(false);
      }
    } else {
      audio.pause();
    }
  };

  const handleStartRecord = async () => {
    setRecordError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setRecordError("Browser Anda tidak mendukung perekaman mikrofon.");
      return;
    }

    try {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      setRecordedUrl(null);

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e: BlobEvent) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;
        setRecordedUrl(url);
        setIsRecording(false);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch (err) {
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        setRecordError(
          "Izin mikrofon ditolak. Aktifkan izin mikrofon di browser Anda."
        );
      } else {
        setRecordError("Gagal memulai perekaman audio.");
      }
      setIsRecording(false);
    }
  };

  const handleStopRecord = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
  };

  const runEvaluation = (text: string, mode: "arab" | "latin") => {
    if (!currentAyat) return;
    const result = evaluateRecitation(
      text,
      currentAyat.teksArab,
      currentAyat.teksLatin,
      mode
    );
    setEvaluation(result);
    saveTilawahHistory({
      surah: currentAyat.surah,
      nomorAyat: currentAyat.nomorAyat,
      mode,
      scorePercent: result.scorePercent,
      feedback: result.feedback,
      timestamp: new Date().toISOString(),
    });
  };

  const handleKoreksiBacaan = () => {
    if (!currentAyat) return;
    setSpeechNotice(null);

    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      setSpeechNotice(
        "Web Speech API tidak tersedia di browser ini. Silakan gunakan mode Koreksi Manual di bawah."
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
        setSpokenTranscript(transcript);
        runEvaluation(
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
            "Pengenalan suara tidak menangkap bacaan. Coba lagi atau gunakan Koreksi Manual."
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
    if (!manualInput.trim()) return;
    setSpokenTranscript(manualInput.trim());
    runEvaluation(manualInput.trim(), "latin");
  };

  const handleNextAyat = () => {
    if (currentIndex + 1 < ayatList.length) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setCurrentIndex(0);
    }
  };

  if (!currentAyat) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center">
        <p className="text-sm text-stone-600">Data surah tidak tersedia.</p>
      </div>
    );
  }

  const downloadFileName = `tilawah_${currentAyat.surah
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")}_ayat_${currentAyat.nomorAyat}.webm`;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="rounded-2xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 p-6 text-white shadow-md">
        <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-50">
          Latihan Tilawah Mandiri
        </span>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">
          Baca, Rekam &amp; Koreksi Bacaan
        </h1>
        <p className="mt-1 text-sm text-emerald-50/90">
          Pilih surah untuk berlatih membaca ayat satu per satu, dengarkan audio
          tilawah, rekam suara Anda, dan cek kecocokan bacaan.
        </p>
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex-1 min-w-[220px]">
            <label
              htmlFor="surah-select"
              className="block text-xs font-semibold uppercase tracking-wider text-stone-500"
            >
              Pilih Surah
            </label>
            <select
              id="surah-select"
              value={selectedSurah}
              onChange={(e) => handleSelectSurah(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2.5 text-sm font-semibold text-stone-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            >
              {surahOptions.map((item) => (
                <option key={item.nama} value={item.nama}>
                  Surah {item.nama} ({item.jumlahAyat} Ayat)
                </option>
              ))}
            </select>
          </div>

          <div className="text-right">
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">
              Progres Ayat
            </p>
            <p className="mt-1 text-lg font-bold text-emerald-800">
              Ayat {currentAyat.nomorAyat} / {ayatList.length}
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-5">
        <div className="rounded-xl bg-emerald-50/60 border border-emerald-100 p-5 text-center space-y-3">
          <p
            dir="rtl"
            className="font-arabic text-3xl leading-loose text-emerald-950"
          >
            {currentAyat.teksArab}
          </p>
          <p className="text-sm font-medium italic text-emerald-800">
            {currentAyat.teksLatin}
          </p>
          <p className="text-sm text-stone-700">&ldquo;{currentAyat.arti}&rdquo;</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {currentAyat.audioUrl && (
            <>
              <audio
                ref={tilawahAudioRef}
                src={currentAyat.audioUrl}
                preload="none"
                onPlay={() => setIsPlayingTilawah(true)}
                onPause={() => setIsPlayingTilawah(false)}
                onEnded={() => setIsPlayingTilawah(false)}
              />
              <button
                type="button"
                onClick={handleToggleTilawahAudio}
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
              >
                {isPlayingTilawah
                  ? "❚❚ Jeda Audio Tilawah"
                  : "▶ Putar Audio Tilawah"}
              </button>
            </>
          )}

          {isRecording ? (
            <button
              type="button"
              onClick={handleStopRecord}
              className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700"
            >
              Hentikan
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStartRecord}
              className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
            >
              Rekam Bacaan
            </button>
          )}

          <button
            type="button"
            onClick={handleKoreksiBacaan}
            className="rounded-xl border border-sky-600 bg-sky-50 px-4 py-2 text-sm font-semibold text-sky-800 transition hover:bg-sky-100"
          >
            {isListening ? "Mendengarkan... (Klik Stop)" : "Koreksi Bacaan"}
          </button>

          {speechSupported && (
            <select
              aria-label="Bahasa pengenalan suara"
              value={speechLang}
              onChange={(e) =>
                setSpeechLang(e.target.value as "ar-SA" | "id-ID")
              }
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700"
            >
              <option value="ar-SA">Bahasa Arab (ar-SA)</option>
              <option value="id-ID">Latin / Indonesia (id-ID)</option>
            </select>
          )}
        </div>

        {recordError && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
            {recordError}
          </p>
        )}

        {recordedUrl && (
          <div className="flex flex-col gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <audio controls src={recordedUrl} className="w-full sm:max-w-sm" />
            <a
              href={recordedUrl}
              download={downloadFileName}
              className="inline-flex shrink-0 items-center justify-center rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
            >
              Unduh
            </a>
          </div>
        )}

        {speechNotice && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
            {speechNotice}
          </p>
        )}

        {evaluation && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-emerald-950">
                Hasil Koreksi: {evaluation.feedback}
              </p>
              <span className="rounded-full bg-emerald-700 px-3 py-0.5 text-xs font-bold text-white">
                {evaluation.scorePercent}%
              </span>
            </div>
            {spokenTranscript && (
              <p className="text-xs text-stone-600">
                Teks terdeteksi:{" "}
                <span className="font-medium text-stone-800">
                  {spokenTranscript}
                </span>
              </p>
            )}
            {evaluation.missedWords.length > 0 && (
              <p className="text-xs text-rose-700">
                Kata yang mungkin belum tepat:{" "}
                <span className="font-semibold">
                  {evaluation.missedWords.join(", ")}
                </span>
              </p>
            )}
            <p className="text-[11px] text-stone-500">
              {evaluation.disclaimer}
            </p>
          </div>
        )}

        <form
          onSubmit={handleManualSubmit}
          className="rounded-xl border border-stone-200 bg-stone-50 p-4 space-y-2.5"
        >
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
            Koreksi Manual (Alternatif jika Web Speech API tidak didukung)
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
              Cek Bacaan Manual
            </button>
          </div>
        </form>

        <div className="flex items-center justify-between border-t border-stone-100 pt-4">
          <button
            type="button"
            onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
            disabled={currentIndex === 0}
            className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 transition hover:bg-stone-100 disabled:opacity-40"
          >
            &larr; Ayat Sebelumnya
          </button>

          <button
            type="button"
            onClick={handleNextAyat}
            className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
          >
            {currentIndex + 1 < ayatList.length
              ? "Lanjut Ayat →"
              : "Ulangi dari Ayat 1"}
          </button>
        </div>
      </section>
    </div>
  );
}
