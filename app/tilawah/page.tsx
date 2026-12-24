"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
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

interface AyatCardProps {
  ayat: AyatEntry;
  speechSupported: boolean;
  speechLang: "ar-SA" | "id-ID";
  isActiveAudio: boolean;
  onAudioPlay: (nomorAyat: number) => void;
  onAudioPause: (nomorAyat: number) => void;
  evaluation?: RecitationEvaluation;
  onEvaluated: (nomorAyat: number, result: RecitationEvaluation) => void;
  registerCardRef: (nomorAyat: number, el: HTMLElement | null) => void;
}

function TilawahAyatCard({
  ayat,
  speechSupported,
  speechLang,
  isActiveAudio,
  onAudioPlay,
  onAudioPause,
  evaluation,
  onEvaluated,
  registerCardRef,
}: AyatCardProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const objectUrlRef = useRef<string | null>(null);

  const [isListening, setIsListening] = useState(false);
  const [spokenTranscript, setSpokenTranscript] = useState("");
  const [manualInput, setManualInput] = useState("");
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    if (!isActiveAudio && audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
  }, [isActiveAudio]);

  useEffect(() => {
    return () => {
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const handleToggleAudio = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      onAudioPlay(ayat.nomorAyat);
      try {
        await audio.play();
      } catch {
        setIsPlaying(false);
      }
    } else {
      audio.pause();
      onAudioPause(ayat.nomorAyat);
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
    const result = evaluateRecitation(
      text,
      ayat.teksArab,
      ayat.teksLatin,
      mode
    );
    saveTilawahHistory({
      surah: ayat.surah,
      nomorAyat: ayat.nomorAyat,
      mode,
      scorePercent: result.scorePercent,
      feedback: result.feedback,
      timestamp: new Date().toISOString(),
    });
    onEvaluated(ayat.nomorAyat, result);
  };

  const handleKoreksiBacaan = () => {
    setSpeechNotice(null);
    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      setSpeechNotice(
        "Web Speech API tidak tersedia di browser ini. Silakan gunakan Koreksi Manual di bawah."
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
        runEvaluation(transcript, speechLang === "ar-SA" ? "arab" : "latin");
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

  const downloadFileName = `tilawah_${ayat.surah
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")}_ayat_${ayat.nomorAyat}.webm`;

  return (
    <article
      ref={(el) => registerCardRef(ayat.nomorAyat, el)}
      className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4 scroll-mt-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
        <span className="inline-flex h-8 items-center rounded-full bg-emerald-700 px-3 text-xs font-bold text-white">
          Ayat {ayat.nomorAyat}
        </span>
        {evaluation && (
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              evaluation.scorePercent >= 80
                ? "bg-emerald-100 text-emerald-800"
                : evaluation.scorePercent >= 50
                  ? "bg-amber-100 text-amber-800"
                  : "bg-rose-100 text-rose-800"
            }`}
          >
            Skor: {evaluation.scorePercent}% &bull; {evaluation.feedback}
          </span>
        )}
      </div>

      <div className="rounded-xl bg-emerald-50/50 border border-emerald-100 p-4 space-y-2">
        <p
          dir="rtl"
          className="font-arabic text-2xl sm:text-3xl leading-loose text-emerald-950 text-right"
        >
          {ayat.teksArab}
        </p>
        <p className="text-sm font-medium italic text-emerald-800">
          {ayat.teksLatin}
        </p>
        <p className="text-sm text-stone-700">&ldquo;{ayat.arti}&rdquo;</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {ayat.audioUrl && (
          <>
            <audio
              ref={audioRef}
              src={ayat.audioUrl}
              preload="none"
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={() => {
                setIsPlaying(false);
                onAudioPause(ayat.nomorAyat);
              }}
            />
            <button
              type="button"
              onClick={handleToggleAudio}
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
            >
              {isPlaying ? "❚❚ Jeda Audio Tilawah" : "▶ Putar Audio Tilawah"}
            </button>
          </>
        )}

        {isRecording ? (
          <button
            type="button"
            onClick={handleStopRecord}
            className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white transition hover:bg-rose-700"
          >
            Hentikan
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStartRecord}
            className="rounded-xl bg-emerald-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white transition hover:bg-emerald-800"
          >
            Rekam Bacaan
          </button>
        )}

        <button
          type="button"
          onClick={handleKoreksiBacaan}
          className="rounded-xl border border-sky-600 bg-sky-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-sky-800 transition hover:bg-sky-100"
        >
          {isListening ? "Mendengarkan... (Klik Stop)" : "Koreksi Bacaan"}
        </button>
      </div>

      {recordError && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800">
          {recordError}
        </p>
      )}

      {recordedUrl && (
        <div className="flex flex-col gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <audio controls src={recordedUrl} className="w-full sm:max-w-sm" />
          <a
            href={recordedUrl}
            download={downloadFileName}
            className="inline-flex shrink-0 items-center justify-center rounded-xl bg-emerald-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition hover:bg-emerald-800"
          >
            Unduh Rekaman
          </a>
        </div>
      )}

      {speechNotice && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900">
          {speechNotice}
        </p>
      )}

      {evaluation && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs sm:text-sm font-bold text-emerald-950">
              Hasil Koreksi: {evaluation.feedback}
            </p>
            <span className="rounded-full bg-emerald-700 px-2.5 py-0.5 text-xs font-bold text-white">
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
              Kata yang mungkin salah:{" "}
              <span className="font-semibold">
                {evaluation.missedWords.join(", ")}
              </span>
            </p>
          )}
          <p className="text-[11px] text-stone-500">{evaluation.disclaimer}</p>
        </div>
      )}

      <form
        onSubmit={handleManualSubmit}
        className="rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-2"
      >
        <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
          Koreksi Manual{" "}
          {!speechSupported ? "(Web Speech API tidak tersedia)" : "(Opsional)"}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="Ketik atau tempel bacaan Latin ayat ini..."
            className="flex-1 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs sm:text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-xl border border-stone-300 bg-white px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-stone-700 transition hover:bg-stone-100"
          >
            Cek Manual
          </button>
        </div>
      </form>
    </article>
  );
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
  const [speechSupported, setSpeechSupported] = useState(false);
  const [speechLang, setSpeechLang] = useState<"ar-SA" | "id-ID">("ar-SA");
  const [activeAudioAyat, setActiveAudioAyat] = useState<number | null>(null);
  const [evaluations, setEvaluations] = useState<
    Record<number, RecitationEvaluation>
  >({});

  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Record<number, HTMLElement | null>>({});

  useEffect(() => {
    setSpeechSupported(getSpeechRecognitionCtor() !== null);
  }, []);

  const ayatList = useMemo(() => {
    return entries
      .filter((item) => item.surah === selectedSurah)
      .sort((a, b) => a.nomorAyat - b.nomorAyat);
  }, [entries, selectedSurah]);

  const handleSelectSurah = (surahName: string) => {
    setSelectedSurah(surahName);
    setActiveAudioAyat(null);
    setEvaluations({});
    cardRefs.current = {};
    if (listContainerRef.current) {
      listContainerRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleScrollTop = () => {
    listContainerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleScrollBottom = () => {
    if (!listContainerRef.current) return;
    listContainerRef.current.scrollTo({
      top: listContainerRef.current.scrollHeight,
      behavior: "smooth",
    });
  };

  const handleEvaluated = (
    nomorAyat: number,
    result: RecitationEvaluation
  ) => {
    setEvaluations((prev) => ({ ...prev, [nomorAyat]: result }));

    const nextEl = cardRefs.current[nomorAyat + 1];
    if (nextEl) {
      setTimeout(() => {
        nextEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 400);
    }
  };

  const evaluatedCount = Object.keys(evaluations).length;
  const averageScore =
    evaluatedCount > 0
      ? Math.round(
          Object.values(evaluations).reduce(
            (sum, item) => sum + item.scorePercent,
            0
          ) / evaluatedCount
        )
      : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section className="rounded-2xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 p-6 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-50">
              Latihan Tilawah Mandiri
            </span>
            <h1 className="mt-2 text-2xl font-bold tracking-tight">
              Surah {selectedSurah} &mdash; {ayatList.length} Ayat
            </h1>
            <p className="mt-1 text-sm text-emerald-50/90">
              Baca seluruh ayat dari ayat 1 hingga akhir, putar contoh audio,
              rekam bacaan, dan cek koreksi per ayat.
            </p>
          </div>
          <Link
            href="/"
            className="rounded-xl bg-white/15 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/25"
          >
            &larr; Daftar Surah
          </Link>
        </div>
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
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

          {speechSupported && (
            <div>
              <label
                htmlFor="speech-lang"
                className="block text-xs font-semibold uppercase tracking-wider text-stone-500"
              >
                Bahasa Koreksi Suara
              </label>
              <select
                id="speech-lang"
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

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleScrollTop}
              className="rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-100"
            >
              &uarr; Ke Atas
            </button>
            <button
              type="button"
              onClick={handleScrollBottom}
              className="rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-100"
            >
              &darr; Ke Bawah
            </button>
          </div>
        </div>

        {evaluatedCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900">
            <span>
              Ringkasan Surah: {evaluatedCount} / {ayatList.length} ayat
              dikoreksi
            </span>
            <span>Rata-rata kecocokan: {averageScore}%</span>
          </div>
        )}
      </section>

      <div className="relative">
        <div
          ref={listContainerRef}
          className="max-h-[72vh] overflow-y-auto space-y-4 pr-1"
        >
          {ayatList.map((ayat) => (
            <TilawahAyatCard
              key={`${selectedSurah}-${ayat.nomorAyat}`}
              ayat={ayat}
              speechSupported={speechSupported}
              speechLang={speechLang}
              isActiveAudio={activeAudioAyat === ayat.nomorAyat}
              onAudioPlay={(num) => setActiveAudioAyat(num)}
              onAudioPause={(num) => {
                setActiveAudioAyat((prev) => (prev === num ? null : prev));
              }}
              evaluation={evaluations[ayat.nomorAyat]}
              onEvaluated={handleEvaluated}
              registerCardRef={(num, el) => {
                cardRefs.current[num] = el;
              }}
            />
          ))}
        </div>

        <div className="mt-3 flex justify-end gap-2">
          <button
            type="button"
            onClick={handleScrollTop}
            className="rounded-full border border-emerald-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-emerald-800 shadow-sm transition hover:bg-emerald-50"
          >
            &uarr; Ke Atas
          </button>
          <button
            type="button"
            onClick={handleScrollBottom}
            className="rounded-full border border-emerald-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-emerald-800 shadow-sm transition hover:bg-emerald-50"
          >
            &darr; Ke Bawah
          </button>
        </div>
      </div>
    </div>
  );
}
