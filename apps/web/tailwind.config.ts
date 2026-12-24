import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: { extend: {
    colors: {
      navy: { DEFAULT: "#141433", 800: "#1c1c46", 700: "#26265c" },
      lime2: { DEFAULT: "#b8e62e", dark: "#93c41c" },
      coral: { DEFAULT: "#ff6b4a", light: "#ffe3db" },
      lav: "#f4f3fa", violet2: "#7c6cf0",
    },
    boxShadow: { card: "0 6px 20px rgba(20,20,51,.07)", nav: "0 14px 32px rgba(20,20,51,.28)" },
  } },
  plugins: [],
};
export default config;
