/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        charcoal: "#1A1D20",
        surface: "#F4F6F8",
        line: "#E2E8F0",
        gold: {
          DEFAULT: "#F59E0B",
          dark: "#D97706",
        },
        ok: "#10B981",
        danger: "#EF4444",
      },
      fontFamily: {
        sindhi: ['"Noto Naskh Arabic"', "Lateef", "serif"],
      },
    },
  },
  plugins: [],
};