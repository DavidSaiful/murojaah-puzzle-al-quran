"use client";

import { useEffect, useRef, useState } from "react";
import PlaybackSpeedControl from "@/components/PlaybackSpeedControl";
import {
  getStoredPlaybackSpeed,
  type PlaybackSpeed,
  saveStoredPlaybackSpeed,
} from "@/lib/audioManager";
import { getStoredUserProfile } from "@/lib/reward";

interface AyatRecorderProps {
  surah: string;
  nomorAyat: number;
  isAnswerCorrect: boolean;
  bonusClaimed: boolean;
  onValidRecordingBonus: () => void;
}

const MIME_CANDIDATES: string[] = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

function getSupportedMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") {
    return undefined;
  }
  return MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type));
}

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, "0");
  const secs = (totalSeconds % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

export default function AyatRecorder({
  surah,
  nomorAyat,
  isAnswerCorrect,
  bonusClaimed,
  onValidRecordingBonus,
}: AyatRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedTimestamp, setRecordedTimestamp] = useState<number | null>(
    null
  );
  const [statusText, setStatusText] = useState<string | null>(null);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [telegramStatus, setTelegramStatus] = useState<
    "idle" | "sending" | "sent" | "error"
  >("idle");
  const [telegramMessage, setTelegramMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(() =>
    getStoredPlaybackSpeed()
  );
  const recordedAudioRef = useRef<HTMLAudioElement | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordedBlobRef = useRef<Blob | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const isAnswerCorrectRef = useRef(isAnswerCorrect);
  const onBonusRef = useRef(onValidRecordingBonus);

  isAnswerCorrectRef.current = isAnswerCorrect;
  onBonusRef.current = onValidRecordingBonus;

  const stopTracksAndTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  const clearRecording = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    recordedBlobRef.current = null;
    setRecordedUrl(null);
    setRecordedTimestamp(null);
    setStatusText(null);
    setStorageNotice(null);
    setTelegramStatus("idle");
    setTelegramMessage(null);
  };

  useEffect(() => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
    }
    stopTracksAndTimer();
    clearRecording();
    setIsRecording(false);
    setElapsedSeconds(0);
    setError(null);
  }, [surah, nomorAyat]);

  useEffect(() => {
    return () => {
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
      }
    };
  }, []);

  const uploadRecording = async (
    blob: Blob,
    timestamp: number,
    sendTelegram: boolean
  ) => {
    const profile = getStoredUserProfile();
    const formData = new FormData();
    formData.append("file", blob, "rekaman.webm");
    formData.append("userId", profile.userId);
    formData.append("userName", profile.name);
    formData.append("surah", surah);
    formData.append("ayat", String(nomorAyat));
    formData.append("timestamp", String(timestamp));
    formData.append("sendTelegram", sendTelegram ? "true" : "false");

    const res = await fetch("/api/recording", {
      method: "POST",
      body: formData,
    });

    const data = (await res.json().catch(() => ({}))) as {
      driveUrl?: string;
      telegramSent?: boolean;
      error?: string;
    };

    if (data.driveUrl) {
      setStorageNotice(
        "Rekaman tersimpan sementara & berhasil diunggah ke Google Drive."
      );
    } else {
      setStorageNotice(
        "Rekaman hanya tersedia sementara di browser (belum tersimpan ke Google Drive)."
      );
    }

    return { ok: res.ok, ...data };
  };

  const handleSendToTelegram = async () => {
    const blob = recordedBlobRef.current;
    const ts = recordedTimestamp ?? Date.now();
    if (!blob) return;

    setTelegramStatus("sending");
    setTelegramMessage("Mengirim ke Telegram...");

    try {
      const result = await uploadRecording(blob, ts, true);
      if (result.telegramSent) {
        setTelegramStatus("sent");
        setTelegramMessage("Terkirim ke Telegram");
      } else {
        setTelegramStatus("error");
        setTelegramMessage(
          result.error ||
            "Pengiriman ke Telegram belum aktif atau gagal."
        );
      }
    } catch {
      setTelegramStatus("error");
      setTelegramMessage("Gagal mengirim rekaman ke Telegram.");
    }
  };

  const handleStartRecording = async () => {
    setError(null);
    setStorageNotice(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError("Browser Anda tidak mendukung perekaman audio mikrofon.");
      return;
    }

    try {
      clearRecording();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = getSupportedMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        stopTracksAndTimer();
        const blobType = mimeType ?? recorder.mimeType ?? "audio/webm";
        const blob = new Blob(chunksRef.current, { type: blobType });
        const url = URL.createObjectURL(blob);
        const ts = Date.now();

        objectUrlRef.current = url;
        recordedBlobRef.current = blob;
        setRecordedUrl(url);
        setRecordedTimestamp(ts);
        setIsRecording(false);
        setStatusText("Rekaman siap");

        if (isAnswerCorrectRef.current) {
          onBonusRef.current();
        }

        void uploadRecording(blob, ts, false).catch(() => {
          setStorageNotice(
            "Rekaman hanya tersedia sementara di browser (belum tersimpan ke Google Drive)."
          );
        });
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setElapsedSeconds(0);
      setIsRecording(true);
      setStatusText("Merekam...");

      timerRef.current = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      stopTracksAndTimer();
      setIsRecording(false);
      setStatusText(null);

      if (err instanceof DOMException && err.name === "NotAllowedError") {
        setError(
          "Izin mikrofon ditolak. Aktifkan izin mikrofon di browser Anda lalu coba lagi."
        );
      } else {
        setError(
          "Gagal mengakses mikrofon. Pastikan perangkat audio tersedia dan diizinkan."
        );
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

  const handleDeleteRecording = () => {
    clearRecording();
    setError(null);
  };

  const surahSlug = surah.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  const downloadFileName = `rekaman_${surahSlug}_${nomorAyat}_${
    recordedTimestamp ?? Date.now()
  }.webm`;

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Latihan Tilawah Mandiri
          </p>
          <h2 className="mt-0.5 text-base font-bold text-stone-900">
            Rekam Bacaan &bull; Surah {surah} Ayat {nomorAyat}
          </h2>
          <p className="mt-0.5 text-xs text-stone-500">
            {bonusClaimed
              ? "Bonus tilawah +5 poin sudah diberikan untuk ayat ini."
              : isAnswerCorrect
                ? "Jawaban sudah benar — rekam bacaan untuk mendapat bonus +5 poin."
                : "Selesaikan susunan kata dengan benar lalu rekam bacaan untuk bonus +5 poin."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {statusText && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                isRecording
                  ? "bg-rose-50 text-rose-700"
                  : "bg-emerald-50 text-emerald-700"
              }`}
            >
              {isRecording && (
                <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" />
              )}
              {statusText}
              {isRecording ? ` (${formatDuration(elapsedSeconds)})` : ""}
            </span>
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
              onClick={handleStartRecording}
              className="rounded-xl border border-emerald-700 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
            >
              Rekam Bacaan
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
          {error}
        </p>
      )}

      {recordedUrl && (
        <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <audio
              ref={recordedAudioRef}
              controls
              src={recordedUrl}
              onLoadedMetadata={() => {
                if (recordedAudioRef.current) {
                  recordedAudioRef.current.playbackRate = playbackSpeed;
                }
              }}
              onPlay={() => {
                if (recordedAudioRef.current) {
                  recordedAudioRef.current.playbackRate = playbackSpeed;
                }
              }}
              className="w-full sm:max-w-sm"
            />
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDeleteRecording}
                className="rounded-xl border border-rose-300 bg-white px-3.5 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-50"
              >
                Hapus Rekaman
              </button>
              <a
                href={recordedUrl}
                download={downloadFileName}
                className="inline-flex items-center justify-center rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
              >
                Unduh Rekaman
              </a>
              <button
                type="button"
                onClick={handleSendToTelegram}
                disabled={telegramStatus === "sending"}
                className="inline-flex items-center justify-center rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {telegramStatus === "sending"
                  ? "Mengirim..."
                  : "Kirim ke Telegram"}
              </button>
            </div>
          </div>
          <PlaybackSpeedControl
            speed={playbackSpeed}
            onChange={(nextSpeed) => {
              setPlaybackSpeed(nextSpeed);
              saveStoredPlaybackSpeed(nextSpeed);
              if (recordedAudioRef.current) {
                recordedAudioRef.current.playbackRate = nextSpeed;
              }
            }}
            compact
          />
          <p className="text-xs text-stone-500">
            Klik &ldquo;Kirim ke Telegram&rdquo; untuk mengirim audio rekaman ke
            bot/grup Telegram yang terhubung.
          </p>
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
          {storageNotice && (
            <p className="text-xs text-stone-500">{storageNotice}</p>
          )}
        </div>
      )}
    </section>
  );
}
