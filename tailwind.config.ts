import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        accent: {
          DEFAULT: "#22d3a8",
          dark: "#0f9d7d",
        },
      },
      fontFamily: {
        display: ["var(--font-sora)"],
      },
    },
  },
  plugins: [],
};

export default config;
