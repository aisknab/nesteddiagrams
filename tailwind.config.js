/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        surface: "#0d1117",
        panel: "#131822",
        accent: "#7dd3fc",
        accentMuted: "#38bdf8",
        line: "#1f2937",
      },
      fontFamily: {
        display: ['"Space Grotesk"', "ui-sans-serif", "system-ui"],
      },
      boxShadow: {
        glow: "0 10px 45px rgba(56, 189, 248, 0.18)",
      },
    },
  },
  plugins: [],
}
