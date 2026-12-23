"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getStoredRewardFallback, getStoredUserProfile } from "@/lib/reward";

interface ScoreRecord {
  userId: string;
  name?: string;
  totalScore?: number;
  streak?: number;
  badges?: string[];
}

interface ScoreItem {
  fileId: string;
  data: ScoreRecord;
}

export default function LeaderboardPage() {
  const [rows, setRows] = useState<ScoreRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function fetchScores() {
      try {
        const res = await fetch("/api/score");
        const json = (await res.json()) as {
          scores?: ScoreItem[];
          error?: string;
        };

        if (!res.ok) {
          throw new Error("DRIVE_UNAVAILABLE");
        }

        const list = (json.scores ?? [])
          .map((item) => item.data)
          .filter((item): item is ScoreRecord => Boolean(item && item.userId))
          .sort((a, b) => (b.totalScore ?? 0) - (a.totalScore ?? 0));

        if (active) {
          setRows(list);
          setFallbackNotice(null);
        }
      } catch {
        if (active) {
          const profile = getStoredUserProfile();
          const localStats = getStoredRewardFallback();
          setRows(
            localStats.totalScore > 0 || localStats.sesiSelesai > 0
              ? [
                  {
                    userId: profile.userId,
                    name: profile.name,
                    totalScore: localStats.totalScore,
                    streak: localStats.streak,
                    badges: localStats.badges,
                  },
                ]
              : []
          );
          setFallbackNotice(
            "Penyimpanan Google Drive belum terhubung — menampilkan data lokal dari browser."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void fetchScores();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">
            Leaderboard
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Peringkat peserta berdasarkan total poin murojaah tertinggi.
          </p>
        </div>

        <Link
          href="/"
          className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
        >
          Kembali ke Dashboard
        </Link>
      </div>

      {fallbackNotice && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">Mode Lokal (Fallback)</p>
          <p className="mt-0.5 text-xs text-amber-800">{fallbackNotice}</p>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-stone-200 text-left text-sm">
            <thead className="bg-stone-50 text-xs font-semibold uppercase tracking-wider text-stone-500">
              <tr>
                <th scope="col" className="px-6 py-3.5">
                  Peringkat
                </th>
                <th scope="col" className="px-6 py-3.5">
                  Nama
                </th>
                <th scope="col" className="px-6 py-3.5 text-right">
                  Total Poin
                </th>
                <th scope="col" className="px-6 py-3.5 text-right">
                  Streak
                </th>
                <th scope="col" className="px-6 py-3.5">
                  Lencana
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 bg-white">
              {loading ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-12 text-center text-stone-500"
                  >
                    Memuat papan peringkat...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-12 text-center text-stone-500"
                  >
                    Belum ada data skor tersimpan.
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => (
                  <tr key={row.userId} className="hover:bg-stone-50/60">
                    <td className="px-6 py-4 font-bold text-emerald-700">
                      #{idx + 1}
                    </td>
                    <td className="px-6 py-4 font-semibold text-stone-900">
                      {row.name || row.userId}
                    </td>
                    <td className="px-6 py-4 text-right font-bold text-stone-900">
                      {row.totalScore ?? 0}
                    </td>
                    <td className="px-6 py-4 text-right font-semibold text-amber-700">
                      {row.streak ?? 0}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1.5">
                        {!row.badges || row.badges.length === 0 ? (
                          <span className="text-xs text-stone-400">-</span>
                        ) : (
                          row.badges.map((badge) => (
                            <span
                              key={badge}
                              className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800"
                            >
                              {badge}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
