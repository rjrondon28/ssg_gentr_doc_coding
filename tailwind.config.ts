import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ide: {
          bg: "#0b0d12",
          panel: "#11141b",
          raised: "#171b24",
          border: "#232a36",
          muted: "#7d8799",
          text: "#d6dbe4",
          accent: "#7c9cff",
          ok: "#4ade80",
          warn: "#fbbf24",
          err: "#f87171",
        },
      },
      fontFamily: {
        mono: [
          "ui-monospace",
          "SFMono-Regular",
          "JetBrains Mono",
          "Menlo",
          "Consolas",
          "monospace",
        ],
      },
    },
  },
  plugins: [],
};

export default config;
