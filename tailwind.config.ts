import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-plus-jakarta)", "system-ui", "sans-serif"],
        arabic: ["var(--font-amiri)", "Traditional Arabic", "serif"],
      },
      colors: {
        emerald: {
          950: "#022c22",
        },
      },
    },
  },
  plugins: [],
};

export default config;
