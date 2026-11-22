import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          900: "#0B132B",
          800: "#1C2541",
          700: "#3A506B",
        },
        gold: {
          600: "#B8860B",
          500: "#D4AF37",
          400: "#E5C158",
          100: "#FAF3DD",
        },
        surface: {
          light: "#F8FAFC",
          card: "#FFFFFF",
          border: "#E2E8F0",
        },
      },
      fontFamily: {
        arabic: ["var(--font-arabic)", "Tajawal", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
