"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import PlaybackSpeedControl from "@/components/PlaybackSpeedControl";
import {
  claimAudioFocus,
  getSpeechRate,
  getStoredPlaybackSpeed,
  type PlaybackSpeed,
  releaseAudioFocus,
  saveStoredPlaybackSpeed,
} from "@/lib/audioManager";
import { evaluateRecitation, RecitationEvaluation } from "@/lib/tilawah";

export interface DoaHajiItem {
  id: string;
  nama: string;
  urutan: number;
  teksArab: string;
  teksLatin: string;
  arti: string;
  audioUrl?: string;
  tips: string;
}

interface DoaHajiCardProps {
  doa: DoaHajiItem;
  totalDoa: number;
  showTips?: boolean;
  onEvaluated?: (doaId: string, scorePercent: number) => void;
}

const HISTORY_KEY = "manasik_haji_history";

export default function DoaHajiCard({
  doa,
  totalDoa,
  showTips = true,
  onEvaluated,
}: DoaHajiCardProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(() =>
    getStoredPlaybackSpeed()
  );
  const isSpeakingRef = useRef(false);

  // Local MediaRecorder
  const [isRecording, setIsRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const objectUrlRef = useRef<string | null>(null);

  // Manual / quick recitation check
  const [manualText, setManualText] = useState("");
  const [evaluation, setEvaluation] = useState<RecitationEvaluation | null>(
    null
  );

  const stopAudio = useCallback(() => {
    isSpeakingRef.current = false;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
  }, []);

  useEffect(() => {
    stopAudio();
    releaseAudioFocus(stopAudio);
    setAudioNotice(null);
    setManualText("");
    setEvaluation(null);
    setRecordError(null);
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setRecordedUrl(null);
  }, [doa.id, stopAudio]);

  useEffect(() => {
    return () => {
      stopAudio();
      releaseAudioFocus(stopAudio);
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
    };
  }, [stopAudio]);

  const playWithSpeechSynthesis = (
    speed: PlaybackSpeed = playbackSpeed,
    lang: "ar-SA" | "id-ID" = "ar-SA"
  ) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setAudioNotice("Audio tidak tersedia di perangkat ini.");
      setIsPlaying(false);
      releaseAudioFocus(stopAudio);
      return;
    }

    window.speechSynthesis.cancel();
    const text =
      lang === "ar-SA" ? doa.teksArab : `${doa.teksLatin}. ${doa.arti}`;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = getSpeechRate(speed);
    utterance.onstart = () => {
      isSpeakingRef.current = true;
      setIsPlaying(true);
    };
    utterance.onend = () => {
      isSpeakingRef.current = false;
      setIsPlaying(false);
      releaseAudioFocus(stopAudio);
    };
    utterance.onerror = () => {
      if (lang === "ar-SA" && doa.teksLatin) {
        playWithSpeechSynthesis(speed, "id-ID");
        return;
      }
      isSpeakingRef.current = false;
      setIsPlaying(false);
      releaseAudioFocus(stopAudio);
      setAudioNotice("Audio tidak tersedia.");
    };

    isSpeakingRef.current = true;
    setIsPlaying(true);
    setAudioNotice(
      lang === "id-ID" ? "Menggunakan suara pembacaan Latin/Arti (id-ID)." : null
    );
    window.speechSynthesis.speak(utterance);
  };

  const handleToggleAudio = async () => {
    if (isPlaying) {
      stopAudio();
      releaseAudioFocus(stopAudio);
      return;
    }

    setAudioNotice(null);
    claimAudioFocus(stopAudio);

    if (doa.audioUrl && doa.audioUrl.trim().length > 0 && audioRef.current) {
      const audio = audioRef.current;
      try {
        audio.playbackRate = playbackSpeed;
        await audio.play();
        setIsPlaying(true);
        return;
      } catch {
        setIsPlaying(false);
        playWithSpeechSynthesis(playbackSpeed);
        return;
      }
    }

    playWithSpeechSynthesis(playbackSpeed);
  };

  const handleSpeedChange = (nextSpeed: PlaybackSpeed) => {
    setPlaybackSpeed(nextSpeed);
    saveStoredPlaybackSpeed(nextSpeed);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
    }
    if (isPlaying && isSpeakingRef.current) {
      playWithSpeechSynthesis(nextSpeed);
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
      setIsRecording(false);
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        setRecordError(
          "Izin mikrofon ditolak. Aktifkan izin mikrofon di browser Anda."
        );
      } else {
        setRecordError("Gagal memulai perekaman audio.");
      }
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

  const handleCheckManual = (e: FormEvent) => {
    e.preventDefault();
    if (!manualText.trim()) return;
    const result = evaluateRecitation(
      manualText.trim(),
      doa.teksArab,
      doa.teksLatin,
      "latin"
    );
    setEvaluation(result);
    onEvaluated?.(doa.id, result.scorePercent);

    try {
      const raw = window.localStorage.getItem(HISTORY_KEY);
      const prev = raw ? (JSON.parse(raw) as unknown[]) : [];
      const next = [
        {
          id: doa.id,
          nama: doa.nama,
          scorePercent: result.scorePercent,
          feedback: result.feedback,
          timestamp: new Date().toISOString(),
        },
        ...prev,
      ].slice(0, 40);
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  return (
    <article className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
      {doa.audioUrl && (
        <audio
          ref={audioRef}
          src={doa.audioUrl}
          preload="none"
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            setIsPlaying(false);
            releaseAudioFocus(stopAudio);
          }}
          onError={() => {
            setIsPlaying(false);
            playWithSpeechSynthesis(playbackSpeed);
          }}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-700 text-xs font-bold text-white">
            {doa.urutan}
          </span>
          <h3 className="text-base sm:text-lg font-bold text-stone-900">
            {doa.nama}
          </h3>
        </div>
        <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600">
          Doa {doa.urutan} dari {totalDoa}
        </span>
      </div>

      <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-4 space-y-2.5">
        <p
          dir="rtl"
          className="font-arabic text-2xl sm:text-3xl leading-loose text-emerald-950 text-right"
        >
          {doa.teksArab}
        </p>
        <p className="text-sm font-medium italic text-emerald-800">
          {doa.teksLatin}
        </p>
        <p className="text-sm text-stone-700">&ldquo;{doa.arti}&rdquo;</p>
      </div>

      {showTips && doa.tips && (
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs text-stone-700">
          <span className="font-bold text-amber-900">Tips: </span>
          {doa.tips}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handleToggleAudio()}
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
        >
          {isPlaying ? "❚❚ Jeda Audio" : "▶ Putar Audio"}
        </button>

        {isRecording ? (
          <button
            type="button"
            onClick={handleStopRecord}
            className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white transition hover:bg-rose-700"
          >
            Berhenti
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handleStartRecord()}
            className="rounded-xl bg-emerald-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white transition hover:bg-emerald-800"
          >
            Rekam Bacaan
          </button>
        )}
      </div>

      <div className="rounded-xl border border-stone-100 bg-stone-50/70 px-3 py-2">
        <PlaybackSpeedControl
          speed={playbackSpeed}
          onChange={handleSpeedChange}
          compact
        />
      </div>

      {audioNotice && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800">
          {audioNotice}
        </p>
      )}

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
            download={`doa_haji_${doa.id}.webm`}
            className="inline-flex shrink-0 items-center justify-center rounded-xl bg-emerald-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition hover:bg-emerald-800"
          >
            Unduh Rekaman
          </a>
        </div>
      )}

      <form
        onSubmit={handleCheckManual}
        className="rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-2"
      >
        <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
          Koreksi Bacaan Latin
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            placeholder="Ketik bacaan Latin doa ini untuk cek kecocokan..."
            className="flex-1 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs sm:text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-xl border border-stone-300 bg-white px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-stone-700 transition hover:bg-stone-100"
          >
            Cek Bacaan
          </button>
        </div>
      </form>

      {evaluation && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-900">
            <span>{evaluation.feedback}</span>
            <span className="rounded-full bg-emerald-700 px-2.5 py-0.5 text-white">
              {evaluation.scorePercent}%
            </span>
          </div>
          {evaluation.missedWords.length > 0 && (
            <p className="text-xs text-rose-700">
              Perlu diulang: {evaluation.missedWords.join(", ")}
            </p>
          )}
        </div>
      )}
    </article>
  );
}
