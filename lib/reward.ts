export interface HitungPoinParams {
  benar: number;
  salah: number;
  waktuDetik: number;
  rekamanValid: boolean;
}

export interface HitungLencanaParams {
  totalScore: number;
  streak: number;
  sesiSelesai: number;
}

export interface UserProfile {
  userId: string;
  name: string;
}

export interface RewardStats {
  totalScore: number;
  streak: number;
  badges: string[];
  sesiSelesai: number;
}

const USER_PROFILE_KEY = "murojaah_user_profile";
const REWARD_FALLBACK_KEY = "murojaah_reward_fallback";

export function hitungPoin({
  benar,
  salah,
  waktuDetik: _waktuDetik,
  rekamanValid,
}: HitungPoinParams): number {
  const base = Math.max(0, benar * 10 - salah * 5);
  const bonusTanpaSalah = salah === 0 && benar > 0 ? 5 : 0;
  const bonusRekaman = rekamanValid ? 5 : 0;
  return base + bonusTanpaSalah + bonusRekaman;
}

export function hitungBintang(waktuDetik: number): 1 | 2 | 3 {
  if (waktuDetik < 60) return 3;
  if (waktuDetik < 120) return 2;
  return 1;
}

export function updateStreak(prev: number, benar: boolean): number {
  return benar ? prev + 1 : 0;
}

export function hitungLencana({
  totalScore,
  streak,
  sesiSelesai,
}: HitungLencanaParams): string[] {
  const badges: string[] = [];
  if (sesiSelesai >= 1) badges.push("Pemula");
  if (totalScore >= 100) badges.push("Rajin");
  if (streak >= 3) badges.push("Konsisten");
  if (totalScore >= 500) badges.push("Master");
  return badges;
}

export function getStoredUserProfile(): UserProfile {
  if (typeof window === "undefined") {
    return { userId: "guest", name: "Peserta" };
  }
  try {
    const raw = window.localStorage.getItem(USER_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserProfile>;
      if (parsed.userId && parsed.name) {
        return { userId: parsed.userId, name: parsed.name };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { userId: "guest", name: "Peserta" };
}

export function saveStoredUserProfile(profile: UserProfile): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(USER_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
}

export function getStoredRewardFallback(): RewardStats {
  if (typeof window === "undefined") {
    return { totalScore: 0, streak: 0, badges: [], sesiSelesai: 0 };
  }
  try {
    const raw = window.localStorage.getItem(REWARD_FALLBACK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RewardStats>;
      return {
        totalScore: typeof parsed.totalScore === "number" ? parsed.totalScore : 0,
        streak: typeof parsed.streak === "number" ? parsed.streak : 0,
        badges: Array.isArray(parsed.badges) ? parsed.badges : [],
        sesiSelesai:
          typeof parsed.sesiSelesai === "number" ? parsed.sesiSelesai : 0,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { totalScore: 0, streak: 0, badges: [], sesiSelesai: 0 };
}

export function saveStoredRewardFallback(stats: RewardStats): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(REWARD_FALLBACK_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage errors
  }
}
