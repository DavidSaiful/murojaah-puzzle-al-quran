import Link from "next/link";

export default function LeaderboardPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">
            Leaderboard
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Papan peringkat skor murojaah (placeholder statis &mdash; penyimpanan
            skor akan ditambahkan pada tahap berikutnya).
          </p>
        </div>

        <Link
          href="/"
          className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
        >
          Kembali ke Dashboard
        </Link>
      </div>

      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-stone-200 text-left text-sm">
            <thead className="bg-stone-50 text-xs font-semibold uppercase tracking-wider text-stone-500">
              <tr>
                <th scope="col" className="px-6 py-3.5">
                  Peringkat
                </th>
                <th scope="col" className="px-6 py-3.5">
                  Nama Peserta
                </th>
                <th scope="col" className="px-6 py-3.5">
                  Surah Terakhir
                </th>
                <th scope="col" className="px-6 py-3.5 text-right">
                  Total Poin
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 bg-white">
              <tr>
                <td
                  colSpan={4}
                  className="px-6 py-12 text-center text-stone-500"
                >
                  Belum ada data skor tersimpan.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
