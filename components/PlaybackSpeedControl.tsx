"use client";

import { PLAYBACK_SPEEDS, type PlaybackSpeed } from "@/lib/audioManager";

interface PlaybackSpeedControlProps {
  speed: PlaybackSpeed;
  onChange: (speed: PlaybackSpeed) => void;
  compact?: boolean;
  label?: string;
}

export default function PlaybackSpeedControl({
  speed,
  onChange,
  compact = false,
  label = "Kecepatan",
}: PlaybackSpeedControlProps) {
  return (
    <div
      className="inline-flex flex-wrap items-center gap-1.5"
      role="group"
      aria-label={label}
    >
      <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 mr-0.5">
        {label}:
      </span>
      {PLAYBACK_SPEEDS.map((option) => {
        const isActive = speed === option;
        return (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            aria-pressed={isActive}
            className={`rounded-lg border font-semibold transition ${
              compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1 text-xs"
            } ${
              isActive
                ? "border-emerald-700 bg-emerald-700 text-white shadow-sm"
                : "border-stone-300 bg-white text-stone-700 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800"
            }`}
          >
            {option}x
          </button>
        );
      })}
    </div>
  );
}
