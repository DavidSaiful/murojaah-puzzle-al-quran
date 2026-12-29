"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

interface NavItem {
  href: string;
  label: string;
  tooltip: string;
  activeClass: string;
  idleClass: string;
  iconColor: string;
  icon: JSX.Element;
}

const GROUP_ONE: NavItem[] = [
  {
    href: "/",
    label: "Dashboard",
    tooltip: "Dashboard — lihat progres dan daftar surah",
    activeClass:
      "bg-emerald-50 text-[#059669] border-emerald-200 shadow-sm",
    idleClass:
      "text-stone-700 border-transparent hover:bg-emerald-50/70 hover:text-[#059669]",
    iconColor: "#059669",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110"
        aria-hidden="true"
      >
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    ),
  },
  {
    href: "/leaderboard",
    label: "Leaderboard",
    tooltip: "Leaderboard — lihat peringkat skor peserta",
    activeClass: "bg-amber-50 text-[#d97706] border-amber-200 shadow-sm",
    idleClass:
      "text-stone-700 border-transparent hover:bg-amber-50/70 hover:text-[#d97706]",
    iconColor: "#d97706",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6"
        aria-hidden="true"
      >
        <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
        <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
        <path d="M4 22h16" />
        <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
        <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
        <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
      </svg>
    ),
  },
];

const GROUP_TWO: NavItem[] = [
  {
    href: "/tilawah",
    label: "Latihan Tilawah",
    tooltip: "Latihan Tilawah — baca, rekam & koreksi ayat",
    activeClass: "bg-cyan-50 text-[#0891b2] border-cyan-200 shadow-sm",
    idleClass:
      "text-stone-700 border-transparent hover:bg-cyan-50/70 hover:text-[#0891b2]",
    iconColor: "#0891b2",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110"
        aria-hidden="true"
      >
        <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
        <line x1="12" x2="12" y1="19" y2="22" />
      </svg>
    ),
  },
  {
    href: "/sambung-ayat",
    label: "Sambung Ayat",
    tooltip: "Sambung Ayat — latihan sambung bacaan satu surah",
    activeClass: "bg-indigo-50 text-[#4f46e5] border-indigo-200 shadow-sm",
    idleClass:
      "text-stone-700 border-transparent hover:bg-indigo-50/70 hover:text-[#4f46e5]",
    iconColor: "#4f46e5",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110 group-hover:rotate-6"
        aria-hidden="true"
      >
        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
      </svg>
    ),
  },
  {
    href: "/sholat",
    label: "Latihan Sholat",
    tooltip: "Latihan Sholat — panduan urutan rukun, bacaan, audio & kuis gerakan",
    activeClass: "bg-teal-50 text-[#0d9488] border-teal-200 shadow-sm",
    idleClass:
      "text-stone-700 border-transparent hover:bg-teal-50/70 hover:text-[#0d9488]",
    iconColor: "#0d9488",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110"
        aria-hidden="true"
      >
        <path d="M12 3a3 3 0 0 0-3 3v2H6l-2 4v8h16v-8l-2-4h-3V6a3 3 0 0 0-3-3z" />
        <path d="M9 20v-5a3 3 0 0 1 6 0v5" />
      </svg>
    ),
  },
  {
    href: "/manasik-haji",
    label: "Manasik Haji",
    tooltip: "Manasik Haji — panduan doa berurutan, audio, pengulangan & kuis",
    activeClass: "bg-emerald-50 text-[#0f766e] border-emerald-200 shadow-sm",
    idleClass:
      "text-stone-700 border-transparent hover:bg-emerald-50/70 hover:text-[#0f766e]",
    iconColor: "#0f766e",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110"
        aria-hidden="true"
      >
        <path d="M4 7l8-4 8 4v10l-8 4-8-4V7z" />
        <path d="M4 7l8 4 8-4" />
        <path d="M12 11v10" />
      </svg>
    ),
  },
  {
    href: "/bonus",
    label: "Bonus",
    tooltip: "Bonus — kumpulan lagu islami",
    activeClass: "bg-teal-50 text-[#0f766e] border-teal-200 shadow-sm",
    idleClass:
      "text-stone-700 border-transparent hover:bg-teal-50/70 hover:text-[#0f766e]",
    iconColor: "#0f766e",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110 group-hover:rotate-12"
        aria-hidden="true"
      >
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
      </svg>
    ),
  },
];

function NavLinkPill({
  item,
  isActive,
}: {
  item: NavItem;
  isActive: boolean;
}) {
  return (
    <Link
      href={item.href}
      title={item.tooltip}
      className={`group relative flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs sm:text-sm font-semibold transition-all duration-200 ${
        isActive ? item.activeClass : item.idleClass
      }`}
    >
      <span style={isActive ? { color: item.iconColor } : undefined}>
        {item.icon}
      </span>
      <span className="truncate">{item.label}</span>

      <span
        role="tooltip"
        className="pointer-events-none absolute left-1/2 top-full z-30 mt-2 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-stone-900 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 md:block"
      >
        {item.tooltip}
      </span>
    </Link>
  );
}

export default function Navbar() {
  const pathname = usePathname();

  const isRouteActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <header className="sticky top-0 z-20 border-b border-emerald-900/10 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl flex-col gap-2.5 px-4 py-3 sm:px-6 md:flex-row md:items-center md:justify-between">
        <Link
          href="/"
          className="flex items-center gap-2.5 text-emerald-900 transition hover:opacity-85 shrink-0"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-700 to-teal-700 text-lg font-bold text-white shadow-sm">
            م
          </span>
          <div>
            <p className="text-base font-bold leading-tight tracking-tight">
              Ruang Latihan Ibadah Digital
            </p>
            <p className="text-xs font-medium text-emerald-700">
              Al-Quran, Sholat &amp; Manasik Haji
            </p>
          </div>
        </Link>

        <nav
          aria-label="Navigasi utama"
          className="flex flex-wrap items-center gap-1.5 sm:gap-2"
        >
          {GROUP_ONE.map((item) => (
            <NavLinkPill
              key={item.href}
              item={item}
              isActive={isRouteActive(item.href)}
            />
          ))}

          <span
            aria-hidden="true"
            className="hidden h-5 w-px bg-stone-200 sm:inline-block"
          />

          {GROUP_TWO.map((item) => (
            <NavLinkPill
              key={item.href}
              item={item}
              isActive={isRouteActive(item.href)}
            />
          ))}
        </nav>
      </div>
    </header>
  );
}
