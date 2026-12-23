"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  getStoredRewardFallback,
  getStoredUserProfile,
  RewardStats,
  saveStoredUserProfile,
} from "@/lib/reward";

interface ScoreApiResponse {
  userId?: string;
  data?: {
    totalScore?: number;
    streak?: number;
    badges?: string[];
    sesiSelesai?: number;
  } | null;
}

export default function UserProfileBar() {
  const [userId, setUserId] = useState("guest");
  const [nameInput, setNameInput] = useState("Peserta");
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [stats, setStats] = useState<RewardStats>({
    totalScore: 0,
    streak: 0,
    badges: [],
    sesiSelesai: 0,
  });

  const loadScoreForUser = async (targetUserId: string) => {
    const fallback = getStoredRewardFallback();
    setStats(fallback);

    try {
      const res = await fetch(
        `/api/score?userId=${encodeURIComponent(targetUserId)}`
      );
      if (!res.ok) return;
      const json = (await res.json()) as ScoreApiResponse;
      if (json.data) {
        setStats({
          totalScore:
            typeof json.data.totalScore === "number"
              ? json.data.totalScore
              : fallback.totalScore,
          streak:
            typeof json.data.streak === "number"
              ? json.data.streak
              : fallback.streak,
          badges: Array.isArray(json.data.badges)
            ? json.data.badges
            : fallback.badges,
          sesiSelesai:
            typeof json.data.sesiSelesai === "number"
              ? json.data.sesiSelesai
              : fallback.sesiSelesai,
        });
      }
    } catch {
      // keep localStorage fallback
    }
  };

  useEffect(() => {
    const profile = getStoredUserProfile();
    setUserId(profile.userId);
    setNameInput(profile.name);
    void loadScoreForUser(profile.userId);
  }, []);

  const handleSaveName = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim() || "Peserta";
    const slug = trimmed
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
    const nextUserId =
      userId === "guest" && slug && slug !== "peserta"
        ? `${slug}_${Math.random().toString(36).slice(2, 6)}`
        : userId;

    saveStoredUserProfile({ userId: nextUserId, name: trimmed });
    setUserId(nextUserId);
    setNameInput(trimmed);
    setSavedNotice("Profil disimpan");
    setTimeout(() => setSavedNotice(null), 2500);
    void loadScoreForUser(nextUserId);
  };

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <form
          onSubmit={handleSaveName}
          className="flex flex-wrap items-end gap-3"
        >
          <div>
            <label
              htmlFor="user-name-input"
              className="block text-xs font-semibold uppercase tracking-wider text-stone-500"
            >
              Nama Peserta
            </label>
            <input
              id="user-name-input"
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Masukkan nama Anda"
              maxLength={40}
              className="mt-1 w-56 rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2 text-sm font-medium text-stone-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
          >
            Simpan Nama
          </button>
          {savedNotice && (
            <span className="text-xs font-semibold text-emerald-700">
              {savedNotice}
            </span>
          )}
        </form>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl bg-emerald-50 px-3.5 py-2 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
              Total Poin
            </p>
            <p className="text-lg font-extrabold text-emerald-900">
              {stats.totalScore}
            </p>
          </div>
          <div className="rounded-xl bg-amber-50 px-3.5 py-2 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
              Streak
            </p>
            <p className="text-lg font-extrabold text-amber-900">
              {stats.streak}
            </p>
          </div>
          <div className="rounded-xl bg-stone-50 px-3.5 py-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              Lencana
            </p>
            <div className="mt-0.5 flex flex-wrap gap-1.5">
              {stats.badges.length === 0 ? (
                <span className="text-xs text-stone-400">Belum ada</span>
              ) : (
                stats.badges.map((badge) => (
                  <span
                    key={badge}
                    className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800"
                  >
                    {badge}
                  </span>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
