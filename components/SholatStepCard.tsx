"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import PlaybackSpeedControl from "@/components/PlaybackSpeedControl";
import {
  claimAudioFocus,
  getSpeechRate,
  getStoredPlaybackSpeed,
  type PlaybackSpeed,
  releaseAudioFocus,
  saveStoredPlaybackSpeed,
} from "@/lib/audioManager";

export interface SholatStep {
  id: string;
  nama: string;
  gerakan: string;
  teksArab: string;
  teksLatin: string;
  arti: string;
  audioUrl?: string;
  tips: string;
}

interface SholatStepCardProps {
  step: SholatStep;
  stepNumber: number;
  totalSteps: number;
  hideMovementIdentity?: boolean;
}

function PostureIllustration({ stepId }: { stepId: string }) {
  // Simple, clean SVG silhouettes representing prayer postures
  switch (stepId) {
    case "niat":
    case "itidal":
      return (
        <svg viewBox="0 0 64 64" className="h-12 w-12 text-emerald-700" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="32" cy="12" r="5" />
          <path d="M32 17v20" />
          <path d={stepId === "itidal" ? "M22 21l10-2 10 2" : "M25 22v13M39 22v13"} />
          <path d="M27 37l-2 18M37 37l2 18" />
        </svg>
      );
    case "takbiratul-ihram":
      return (
        <svg viewBox="0 0 64 64" className="h-12 w-12 text-emerald-700" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="32" cy="13" r="5" />
          <path d="M32 18v19" />
          <path d="M20 15l4 8h16l4-8" />
          <path d="M27 37l-2 18M37 37l2 18" />
        </svg>
      );
    case "berdiri-alfatihah-surah":
      return (
        <svg viewBox="0 0 64 64" className="h-12 w-12 text-emerald-700" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="32" cy="12" r="5" />
          <path d="M32 17v20" />
          <path d="M24 22l8 4 8-4" />
          <path d="M27 37l-2 18M37 37l2 18" />
        </svg>
      );
    case "ruku":
      return (
        <svg viewBox="0 0 64 64" className="h-12 w-12 text-emerald-700" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="17" cy="24" r="4.5" />
          <path d="M22 25h22" />
          <path d="M44 25v28" />
          <path d="M34 25l3 14 7 1" />
        </svg>
      );
    case "sujud-1":
    case "sujud-2":
      return (
        <svg viewBox="0 0 64 64" className="h-12 w-12 text-emerald-700" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="16" cy="46" r="4" />
          <path d="M20 46c6-12 16-14 24-6" />
          <path d="M44 40l4 10H34" />
          <path d="M12 50h40" />
        </svg>
      );
    case "duduk-antara-sujud":
    case "tasyahud-awal":
    case "tasyahud-akhir":
      return (
        <svg viewBox="0 0 64 64" className="h-12 w-12 text-emerald-700" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="28" cy="18" r="4.5" />
          <path d="M28 23v18" />
          <path d="M28 41h16l-4 9H22" />
          <path d={stepId === "duduk-antara-sujud" ? "M28 29l10 10" : "M28 29l14 7"} />
        </svg>
      );
    case "salam":
      return (
        <svg viewBox="0 0 64 64" className="h-12 w-12 text-emerald-700" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="28" cy="18" r="4.5" />
          <path d="M19 18h-4M37 18h4" />
          <path d="M28 23v18" />
          <path d="M28 41h15l-4 9H22" />
          <path d="M28 29l9 10" />
        </svg>
      );
    default:
      return <span className="text-3xl" aria-hidden="true">🕌</span>;
  }
}

export default function SholatStepCard({
  step,
  stepNumber,
  totalSteps,
  hideMovementIdentity = false,
}: SholatStepCardProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(() =>
    getStoredPlaybackSpeed()
  );
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const isSpeakingRef = useRef(false);

  const stopAudio = useCallback(() => {
    isSpeakingRef.current = false;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
  }, []);

  useEffect(() => {
    stopAudio();
    releaseAudioFocus(stopAudio);
    setAudioNotice(null);
    return () => {
      stopAudio();
      releaseAudioFocus(stopAudio);
    };
  }, [step.id, stopAudio]);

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
    const textToSpeak =
      lang === "ar-SA"
        ? step.teksArab.replace(/۝/g, " ")
        : `${step.teksLatin}. ${step.arti}`;
    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.lang = lang;
    utterance.rate = getSpeechRate(speed);
    utterance.onend = () => {
      isSpeakingRef.current = false;
      setIsPlaying(false);
      releaseAudioFocus(stopAudio);
    };
    utterance.onerror = () => {
      if (lang === "ar-SA" && step.teksLatin) {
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

  const handleToggleAudio = () => {
    if (isPlaying) {
      stopAudio();
      releaseAudioFocus(stopAudio);
      return;
    }

    setAudioNotice(null);
    claimAudioFocus(stopAudio);

    if (step.audioUrl && step.audioUrl.trim().length > 0) {
      const audio = new Audio(step.audioUrl);
      audio.playbackRate = playbackSpeed;
      audioRef.current = audio;
      setIsPlaying(true);
      audio.onended = () => {
        setIsPlaying(false);
        audioRef.current = null;
        releaseAudioFocus(stopAudio);
      };
      audio.onerror = () => {
        audioRef.current = null;
        playWithSpeechSynthesis(playbackSpeed);
      };
      audio.play().catch(() => {
        audioRef.current = null;
        playWithSpeechSynthesis(playbackSpeed);
      });
    } else {
      playWithSpeechSynthesis(playbackSpeed);
    }
  };

  const handleSpeedChange = (nextSpeed: PlaybackSpeed) => {
    setPlaybackSpeed(nextSpeed);
    saveStoredPlaybackSpeed(nextSpeed);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
    } else if (isPlaying && isSpeakingRef.current) {
      playWithSpeechSynthesis(nextSpeed);
    }
  };

  return (
    <article className="rounded-2xl border border-emerald-900/10 bg-white p-5 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-100 pb-5">
        <div className="flex items-center gap-4">
          {!hideMovementIdentity ? (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50">
              <PostureIllustration stepId={step.id} />
            </div>
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-teal-200 bg-teal-50 text-xl font-bold text-teal-700">
              ?
            </div>
          )}

          <div>
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-0.5 text-xs font-semibold text-emerald-700">
              Langkah {stepNumber} dari {totalSteps}
            </span>
            <h2 className="mt-1.5 text-xl font-bold text-stone-900 sm:text-2xl">
              {hideMovementIdentity ? "Tebak Nama Gerakan Sholat" : step.nama}
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={handleToggleAudio}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2 ${
            isPlaying
              ? "bg-teal-700 text-white hover:bg-teal-800"
              : "bg-emerald-700 text-white hover:bg-emerald-800"
          }`}
        >
          {isPlaying ? (
            <>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
                <rect x="6" y="6" width="12" height="12" rx="2" />
              </svg>
              Hentikan Audio
            </>
          ) : (
            <>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
                <path d="M8 5.14v14l11-7-11-7z" />
              </svg>
              Putar Audio
            </>
          )}
        </button>
      </div>

      {audioNotice && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
          {audioNotice}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-100 bg-stone-50/70 px-3 py-2">
        <PlaybackSpeedControl
          speed={playbackSpeed}
          onChange={handleSpeedChange}
          compact
        />
      </div>

      {!hideMovementIdentity && (
        <div className="mt-5 rounded-xl bg-stone-50 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
            Panduan Gerakan
          </p>
          <p className="mt-1 text-sm leading-relaxed text-stone-700">
            {step.gerakan}
          </p>
        </div>
      )}

      <div className="mt-5 rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50/60 to-teal-50/50 p-5 sm:p-6">
        <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
          Bacaan Arab
        </p>
        <p
          dir="rtl"
          className="mt-3 font-arabic text-2xl leading-[2.2] text-emerald-950 sm:text-3xl sm:leading-[2.3]"
        >
          {step.teksArab}
        </p>

        <div className="mt-5 border-t border-emerald-900/10 pt-4 space-y-2.5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-800">
              Latin
            </p>
            <p className="mt-0.5 text-sm italic leading-relaxed text-stone-800 sm:text-base">
              {step.teksLatin}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-800">
              Arti
            </p>
            <p className="mt-0.5 text-sm leading-relaxed text-stone-700">
              &ldquo;{step.arti}&rdquo;
            </p>
          </div>
        </div>
      </div>

      {!hideMovementIdentity && step.tips && (
        <div className="mt-5 flex items-start gap-3 rounded-xl border border-teal-200/80 bg-teal-50/60 p-4">
          <span className="mt-0.5 text-base" aria-hidden="true">
            💡
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-teal-900">
              Tips Praktik
            </p>
            <p className="mt-1 text-sm leading-relaxed text-teal-950/90">
              {step.tips}
            </p>
          </div>
        </div>
      )}
    </article>
  );
}
