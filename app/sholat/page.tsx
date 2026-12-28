"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import sholatData from "@/data/sholat.json";
import SholatStepCard, { type SholatStep } from "@/components/SholatStepCard";

type Mode = "panduan" | "mandiri" | "kuis";

interface QuizAnswer {
  selectedNama: string;
  isCorrect: boolean;
}

interface SholatStats {
  latihanSelesai: number;
  kuisTerbaikBenar: number;
  kuisTotal: number;
}

const STORAGE_KEY = "murojaah_sholat_stats";

function buildQuizOptions(
  steps: SholatStep[],
  targetIndex: number
): string[] {
  const target = steps[targetIndex];
  const others = steps
    .filter((_, idx) => idx !== targetIndex)
    .map((item) => item.nama);

  // Deterministic spread based on targetIndex so options are varied yet stable during renders
  const picked: string[] = [target.nama];
  let offset = (targetIndex * 3 + 1) % others.length;
  while (picked.length < 4 && picked.length < steps.length) {
    const candidate = others[offset];
    if (!picked.includes(candidate)) {
      picked.push(candidate);
    }
    offset = (offset + 2) % others.length;
  }

  // Deterministic shuffle per question index
  return picked
    .map((nama, idx) => ({
      nama,
      sortKey: ((targetIndex + 1) * 17 + idx * 31) % 23,
    }))
    .sort((a, b) => a.sortKey - b.sortKey)
    .map((entry) => entry.nama);
}

export default function LatihanSholatPage() {
  const steps = sholatData as SholatStep[];
  const totalSteps = steps.length;

  const [mode, setMode] = useState<Mode>("panduan");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [mandiriSelesai, setMandiriSelesai] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, QuizAnswer>>(
    {}
  );
  const [quizSelesai, setQuizSelesai] = useState(false);
  const [stats, setStats] = useState<SholatStats>({
    latihanSelesai: 0,
    kuisTerbaikBenar: 0,
    kuisTotal: totalSteps,
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SholatStats>;
        setStats({
          latihanSelesai: parsed.latihanSelesai ?? 0,
          kuisTerbaikBenar: parsed.kuisTerbaikBenar ?? 0,
          kuisTotal: parsed.kuisTotal ?? totalSteps,
        });
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [totalSteps]);

  const saveStats = (nextStats: SholatStats) => {
    setStats(nextStats);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextStats));
    } catch {
      // Ignore storage errors
    }
  };

  const currentStep = steps[currentIndex];
  const quizOptions = useMemo(
    () => buildQuizOptions(steps, currentIndex),
    [steps, currentIndex]
  );

  const jumlahDijawab = Object.keys(quizAnswers).length;
  const jumlahBenar = Object.values(quizAnswers).filter(
    (ans) => ans.isCorrect
  ).length;
  const jumlahSalah = jumlahDijawab - jumlahBenar;

  const handleChangeMode = (nextMode: Mode) => {
    setMode(nextMode);
    setCurrentIndex(0);
    setMandiriSelesai(false);
    setQuizSelesai(false);
    if (nextMode === "kuis") {
      setQuizAnswers({});
    }
  };

  const handlePrev = () => {
    setCurrentIndex((prev) => Math.max(0, prev - 1));
  };

  const handleNext = () => {
    setCurrentIndex((prev) => Math.min(totalSteps - 1, prev + 1));
  };

  const handleMandiriLanjut = () => {
    if (currentIndex < totalSteps - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setMandiriSelesai(true);
      saveStats({
        ...stats,
        latihanSelesai: stats.latihanSelesai + 1,
      });
    }
  };

  const handleMandiriUlangi = () => {
    setCurrentIndex(0);
    setMandiriSelesai(false);
  };

  const handleSelectQuizOption = (optionNama: string) => {
    if (!currentStep || quizAnswers[currentStep.id]) return;

    const isCorrect = optionNama === currentStep.nama;
    const nextAnswers: Record<string, QuizAnswer> = {
      ...quizAnswers,
      [currentStep.id]: {
        selectedNama: optionNama,
        isCorrect,
      },
    };
    setQuizAnswers(nextAnswers);
  };

  const handleFinishQuiz = () => {
    setQuizSelesai(true);
    const totalBenar = Object.values(quizAnswers).filter(
      (a) => a.isCorrect
    ).length;
    if (totalBenar > stats.kuisTerbaikBenar) {
      saveStats({
        ...stats,
        kuisTerbaikBenar: totalBenar,
        kuisTotal: totalSteps,
      });
    }
  };

  const handleResetQuiz = () => {
    setQuizAnswers({});
    setCurrentIndex(0);
    setQuizSelesai(false);
  };

  if (!currentStep) {
    return null;
  }

  const currentQuizAnswer = quizAnswers[currentStep.id];

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 p-6 text-white shadow-md sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-50">
              Rukun &amp; Bacaan Sholat
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
              Latihan Sholat
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-emerald-50/90 sm:text-base">
              Pelajari urutan gerakan dan bacaan sholat lengkap dengan teks Arab,
              latin, arti, dan panduan audio.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <div className="rounded-xl bg-white/15 px-3.5 py-2 backdrop-blur-sm">
              <p className="text-emerald-100">Latihan Selesai</p>
              <p className="mt-0.5 text-base font-bold">
                {stats.latihanSelesai}x
              </p>
            </div>
            <div className="rounded-xl bg-white/15 px-3.5 py-2 backdrop-blur-sm">
              <p className="text-emerald-100">Skor Kuis Terbaik</p>
              <p className="mt-0.5 text-base font-bold">
                {stats.kuisTerbaikBenar}/{stats.kuisTotal}
              </p>
            </div>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Mode Latihan Sholat"
          className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "panduan"}
            onClick={() => handleChangeMode("panduan")}
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              mode === "panduan"
                ? "bg-white text-emerald-800 shadow-sm"
                : "bg-white/10 text-emerald-50 hover:bg-white/20"
            }`}
          >
            1. Panduan Urutan
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "mandiri"}
            onClick={() => handleChangeMode("mandiri")}
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              mode === "mandiri"
                ? "bg-white text-emerald-800 shadow-sm"
                : "bg-white/10 text-emerald-50 hover:bg-white/20"
            }`}
          >
            2. Latihan Mandiri
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "kuis"}
            onClick={() => handleChangeMode("kuis")}
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              mode === "kuis"
                ? "bg-white text-emerald-800 shadow-sm"
                : "bg-white/10 text-emerald-50 hover:bg-white/20"
            }`}
          >
            3. Kuis Gerakan
          </button>
        </div>
      </section>

      {mode === "panduan" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2 mb-3">
              <p className="text-xs font-bold uppercase tracking-wider text-stone-600">
                Daftar Urutan Rukun Sholat
              </p>
              <span className="text-xs font-semibold text-emerald-700">
                Langkah {currentIndex + 1} dari {totalSteps}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {steps.map((item, idx) => {
                const isActive = idx === currentIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      isActive
                        ? "bg-emerald-700 text-white shadow-sm"
                        : "bg-stone-100 text-stone-700 hover:bg-emerald-50 hover:text-emerald-800"
                    }`}
                  >
                    {idx + 1}. {item.nama}
                  </button>
                );
              })}
            </div>
          </div>

          <SholatStepCard
            step={currentStep}
            stepNumber={currentIndex + 1}
            totalSteps={totalSteps}
          />

          <div className="flex items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <button
              type="button"
              onClick={handlePrev}
              disabled={currentIndex === 0}
              className="rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-45"
            >
              &larr; Sebelumnya
            </button>
            <span className="text-sm font-semibold text-stone-600">
              Langkah {currentIndex + 1} dari {totalSteps}
            </span>
            <button
              type="button"
              onClick={handleNext}
              disabled={currentIndex === totalSteps - 1}
              className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Berikutnya &rarr;
            </button>
          </div>
        </div>
      )}

      {mode === "mandiri" && (
        <div className="space-y-5">
          {mandiriSelesai ? (
            <section className="rounded-2xl border border-emerald-200 bg-white p-6 text-center shadow-sm sm:p-8">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-2xl">
                🎉
              </div>
              <h2 className="mt-4 text-xl font-bold text-stone-900 sm:text-2xl">
                Alhamdulillah, Latihan Mandiri Selesai!
              </h2>
              <p className="mt-2 text-sm text-stone-600">
                Anda telah menyelesaikan seluruh {totalSteps} urutan gerakan dan
                bacaan sholat dengan baik.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleMandiriUlangi}
                  className="rounded-xl border border-emerald-700 px-5 py-2.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-50"
                >
                  Ulangi Latihan
                </button>
                <button
                  type="button"
                  onClick={() => handleChangeMode("kuis")}
                  className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
                >
                  Lanjut ke Kuis Gerakan
                </button>
              </div>
            </section>
          ) : (
            <>
              <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold text-stone-600">
                  <span>Progres Latihan Mandiri</span>
                  <span className="text-emerald-700">
                    Langkah {currentIndex + 1} dari {totalSteps}
                  </span>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-stone-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-teal-500 transition-all duration-300"
                    style={{
                      width: `${((currentIndex + 1) / totalSteps) * 100}%`,
                    }}
                  />
                </div>
              </div>

              <SholatStepCard
                step={currentStep}
                stepNumber={currentIndex + 1}
                totalSteps={totalSteps}
              />

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrev}
                    disabled={currentIndex === 0}
                    className="rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Kembali
                  </button>
                  <button
                    type="button"
                    onClick={handleMandiriUlangi}
                    className="rounded-xl border border-teal-300 bg-teal-50 px-4 py-2.5 text-sm font-semibold text-teal-800 transition hover:bg-teal-100"
                  >
                    Ulangi
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleMandiriLanjut}
                  className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
                >
                  {currentIndex === totalSteps - 1
                    ? "Selesai Latihan"
                    : "Lanjut \u2192"}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {mode === "kuis" && (
        <div className="space-y-5">
          {quizSelesai ? (
            <section className="rounded-2xl border border-emerald-200 bg-white p-6 text-center shadow-sm sm:p-8">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-2xl">
                🏆
              </div>
              <h2 className="mt-4 text-xl font-bold text-stone-900 sm:text-2xl">
                Hasil Kuis Gerakan Sholat
              </h2>
              <p className="mt-1 text-sm text-stone-600">
                Ringkasan jawaban Anda dari {totalSteps} gerakan sholat.
              </p>

              <div className="mx-auto mt-6 grid max-w-md grid-cols-3 gap-3">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-xs font-semibold text-emerald-700">Benar</p>
                  <p className="mt-1 text-2xl font-bold text-emerald-900">
                    {jumlahBenar}
                  </p>
                </div>
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
                  <p className="text-xs font-semibold text-rose-700">Salah</p>
                  <p className="mt-1 text-2xl font-bold text-rose-900">
                    {jumlahSalah}
                  </p>
                </div>
                <div className="rounded-xl border border-teal-200 bg-teal-50 p-4">
                  <p className="text-xs font-semibold text-teal-700">Skor</p>
                  <p className="mt-1 text-2xl font-bold text-teal-900">
                    {Math.round((jumlahBenar / totalSteps) * 100)}%
                  </p>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleResetQuiz}
                  className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
                >
                  Ulangi Kuis
                </button>
                <button
                  type="button"
                  onClick={() => handleChangeMode("panduan")}
                  className="rounded-xl border border-stone-300 px-5 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50"
                >
                  Lihat Panduan Urutan
                </button>
                <Link
                  href="/"
                  className="rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-2.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
                >
                  Kembali ke Dashboard
                </Link>
              </div>
            </section>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
                <span className="text-sm font-semibold text-stone-700">
                  Langkah {currentIndex + 1} dari {totalSteps}
                </span>
                <div className="flex items-center gap-3 text-xs font-semibold">
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700">
                    Benar: {jumlahBenar}
                  </span>
                  <span className="rounded-full bg-rose-50 px-3 py-1 text-rose-700">
                    Salah: {jumlahSalah}
                  </span>
                </div>
              </div>

              <SholatStepCard
                step={currentStep}
                stepNumber={currentIndex + 1}
                totalSteps={totalSteps}
                hideMovementIdentity
              />

              <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
                <h3 className="text-base font-bold text-stone-900">
                  Pilih nama gerakan yang sesuai dengan bacaan di atas:
                </h3>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {quizOptions.map((optionNama) => {
                    const isSelected =
                      currentQuizAnswer?.selectedNama === optionNama;
                    const isRightAnswer = optionNama === currentStep.nama;

                    let btnClass =
                      "border-stone-200 bg-stone-50 text-stone-800 hover:border-emerald-400 hover:bg-emerald-50";

                    if (currentQuizAnswer) {
                      if (isRightAnswer) {
                        btnClass =
                          "border-emerald-500 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-500";
                      } else if (isSelected && !currentQuizAnswer.isCorrect) {
                        btnClass =
                          "border-rose-400 bg-rose-50 text-rose-900 ring-1 ring-rose-400";
                      } else {
                        btnClass =
                          "border-stone-200 bg-stone-50 text-stone-400 opacity-75";
                      }
                    }

                    return (
                      <button
                        key={optionNama}
                        type="button"
                        disabled={Boolean(currentQuizAnswer)}
                        onClick={() => handleSelectQuizOption(optionNama)}
                        className={`flex items-center justify-between rounded-xl border px-4 py-3.5 text-left text-sm font-semibold transition ${btnClass}`}
                      >
                        <span>{optionNama}</span>
                        {currentQuizAnswer && isRightAnswer && (
                          <span className="text-xs font-bold text-emerald-700">
                            Benar
                          </span>
                        )}
                        {currentQuizAnswer &&
                          isSelected &&
                          !currentQuizAnswer.isCorrect && (
                            <span className="text-xs font-bold text-rose-700">
                              Salah
                            </span>
                          )}
                      </button>
                    );
                  })}
                </div>

                {currentQuizAnswer && (
                  <div
                    className={`mt-4 rounded-xl p-4 text-sm ${
                      currentQuizAnswer.isCorrect
                        ? "bg-emerald-50 text-emerald-900"
                        : "bg-rose-50 text-rose-900"
                    }`}
                  >
                    <p className="font-bold">
                      {currentQuizAnswer.isCorrect
                        ? "Tepat sekali!"
                        : `Kurang tepat. Jawaban yang benar adalah: ${currentStep.nama}`}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed opacity-90">
                      {currentStep.gerakan}
                    </p>
                  </div>
                )}
              </section>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
                <button
                  type="button"
                  onClick={handlePrev}
                  disabled={currentIndex === 0}
                  className="rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  &larr; Sebelumnya
                </button>

                <span className="text-sm font-semibold text-stone-600">
                  Langkah {currentIndex + 1} dari {totalSteps}
                </span>

                {currentIndex < totalSteps - 1 ? (
                  <button
                    type="button"
                    onClick={handleNext}
                    className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
                  >
                    Berikutnya &rarr;
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleFinishQuiz}
                    disabled={jumlahDijawab < totalSteps}
                    className="rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Lihat Hasil Kuis
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
