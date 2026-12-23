"use client";

import { useEffect, useState } from "react";

type StorageMode = "checking" | "drive" | "local";

export default function StorageStatusBadge() {
  const [mode, setMode] = useState<StorageMode>("checking");

  useEffect(() => {
    let active = true;

    fetch("/api/score")
      .then((res) => {
        if (!active) return;
        setMode(res.ok ? "drive" : "local");
      })
      .catch(() => {
        if (!active) return;
        setMode("local");
      });

    return () => {
      active = false;
    };
  }, []);

  const badgeStyle =
    mode === "drive"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : mode === "local"
        ? "border-amber-200 bg-amber-50 text-amber-800"
        : "border-stone-200 bg-stone-100 text-stone-600";

  const dotStyle =
    mode === "drive"
      ? "bg-emerald-600"
      : mode === "local"
        ? "bg-amber-500"
        : "bg-stone-400";

  const label =
    mode === "drive"
      ? "Penyimpanan: Google Drive"
      : mode === "local"
        ? "Penyimpanan: Lokal (fallback)"
        : "Penyimpanan: Memeriksa...";

  return (
    <div className="flex justify-end">
      <span
        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${badgeStyle}`}
      >
        <span className={`h-2 w-2 rounded-full ${dotStyle}`} />
        {label}
      </span>
    </div>
  );
}
