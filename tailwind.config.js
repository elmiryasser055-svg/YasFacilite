// tailwind.config.js
// CommonJS — متوافق مع Windows (package.json بدون "type": "module").
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  // الألوان والـ tokens تأتي من CSS variables في globals.css — نعرضها فقط هنا
  // ليتمكّن Tailwind من استخدام classes مثل bg-[var(--color-primary-700)].
  theme: {
    extend: {
      fontFamily: {
        // Cairo أساسي (يغطي العربية واللاتينية)، Inter احتياطي للاتينية.
        sans: ["Cairo", "Inter", "Segoe UI", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "Fira Code", "monospace"],
      },
    },
  },
  // dark mode عبر class على <html> — يتحكم به uiStore.applyTheme.
  darkMode: "class",
  plugins: [],
};
