export const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];

const SPEED_STORAGE_KEY = "ruang_ibadah_playback_speed";

let activeStopper: (() => void) | null = null;

/**
 * Stops any currently playing audio/speechSynthesis in another player
 * and registers the new player's stop callback so audio never overlaps.
 */
export function claimAudioFocus(stopCurrent: () => void): void {
  if (activeStopper && activeStopper !== stopCurrent) {
    const prev = activeStopper;
    activeStopper = null;
    try {
      prev();
    } catch {
      // Ignore cleanup errors from unmounted players
    }
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  activeStopper = stopCurrent;
}

export function releaseAudioFocus(stopCurrent: () => void): void {
  if (activeStopper === stopCurrent) {
    activeStopper = null;
  }
}

export function stopAllAudio(): void {
  if (activeStopper) {
    const prev = activeStopper;
    activeStopper = null;
    try {
      prev();
    } catch {
      // Ignore cleanup errors
    }
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export function getSpeechRate(speed: PlaybackSpeed): number {
  return Math.min(2, Math.max(0.5, speed));
}

export function getStoredPlaybackSpeed(): PlaybackSpeed {
  if (typeof window === "undefined") return 1;
  try {
    const raw = window.localStorage.getItem(SPEED_STORAGE_KEY);
    const parsed = Number(raw);
    if ((PLAYBACK_SPEEDS as readonly number[]).includes(parsed)) {
      return parsed as PlaybackSpeed;
    }
  } catch {
    // Ignore storage errors
  }
  return 1;
}

export function saveStoredPlaybackSpeed(speed: PlaybackSpeed): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SPEED_STORAGE_KEY, String(speed));
  } catch {
    // Ignore storage errors
  }
}
