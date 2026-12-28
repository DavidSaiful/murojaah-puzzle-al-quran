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

export interface SpeechFallbackOptions {
  teksArab: string;
  teksLatin: string;
  speed: PlaybackSpeed;
  onStatus: (status: string | null) => void;
  onStart: () => void;
  onEnd: () => void;
  onError: (message: string) => void;
  isCancelled?: () => boolean;
}

function pickVoiceAndPayload(
  voices: SpeechSynthesisVoice[],
  teksArab: string,
  teksLatin: string
): { lang: string; text: string; voice: SpeechSynthesisVoice | null } | null {
  const arVoice = voices.find((v) => v.lang.toLowerCase().startsWith("ar"));
  if (arVoice) {
    return {
      lang: arVoice.lang || "ar-SA",
      text: teksArab.replace(/۝/g, " "),
      voice: arVoice,
    };
  }

  const idVoice = voices.find((v) => v.lang.toLowerCase().startsWith("id"));
  if (idVoice) {
    return {
      lang: idVoice.lang || "id-ID",
      text: teksLatin,
      voice: idVoice,
    };
  }

  const enVoice = voices.find((v) => v.lang.toLowerCase().startsWith("en"));
  if (enVoice) {
    return {
      lang: enVoice.lang || "en-US",
      text: teksLatin,
      voice: enVoice,
    };
  }

  return null;
}

/**
 * Speaks text synchronously inside a click handler when voices are ready,
 * or waits up to 5 x 300ms / voiceschanged if getVoices() is initially empty.
 * Returns a cleanup function that cancels any pending retry timer.
 */
export function speakWithVoiceFallback(
  options: SpeechFallbackOptions
): () => void {
  const {
    teksArab,
    teksLatin,
    speed,
    onStatus,
    onStart,
    onEnd,
    onError,
    isCancelled,
  } = options;

  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    onError("Audio tidak tersedia");
    return () => {};
  }

  const synth = window.speechSynthesis;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let cleanedUp = false;

  const cleanup = () => {
    cleanedUp = true;
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    synth.onvoiceschanged = null;
  };

  const runSpeak = (voices: SpeechSynthesisVoice[]) => {
    if (cleanedUp || isCancelled?.()) return;

    const picked = pickVoiceAndPayload(voices, teksArab, teksLatin);
    if (!picked) {
      onError("Voice tidak ditemukan");
      return;
    }

    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(picked.text);
    utterance.lang = picked.lang;
    if (picked.voice) {
      utterance.voice = picked.voice;
    }
    utterance.rate = getSpeechRate(speed);

    utterance.onstart = () => {
      if (cleanedUp || isCancelled?.()) return;
      onStatus("Memutar...");
      onStart();
    };
    utterance.onend = () => {
      if (cleanedUp || isCancelled?.()) return;
      onStatus(null);
      onEnd();
    };
    utterance.onerror = () => {
      if (cleanedUp || isCancelled?.()) return;
      onError("Audio tidak tersedia");
    };

    onStatus("Memutar...");
    onStart();
    synth.speak(utterance);
  };

  // Clear queue synchronously before checking voices / speaking
  synth.cancel();
  const initialVoices = synth.getVoices();

  if (initialVoices.length > 0) {
    // Call speak() synchronously inside the user click handler
    runSpeak(initialVoices);
    return cleanup;
  }

  // Voices not yet populated: retry every 300ms up to 5 times, or via voiceschanged
  let attempts = 0;
  const maxAttempts = 5;

  const tryLoadVoices = () => {
    if (cleanedUp || isCancelled?.()) {
      cleanup();
      return;
    }
    const loaded = synth.getVoices();
    if (loaded.length > 0) {
      cleanup();
      runSpeak(loaded);
      return;
    }
    attempts += 1;
    if (attempts >= maxAttempts) {
      cleanup();
      onError("Voice tidak ditemukan");
      return;
    }
    retryTimer = setTimeout(tryLoadVoices, 300);
  };

  onStatus("Memutar...");
  synth.onvoiceschanged = () => {
    const loaded = synth.getVoices();
    if (loaded.length > 0) {
      cleanup();
      runSpeak(loaded);
    }
  };
  retryTimer = setTimeout(tryLoadVoices, 300);

  return cleanup;
}
