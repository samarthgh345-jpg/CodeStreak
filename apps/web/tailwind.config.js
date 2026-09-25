/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: '#0a0a0a',
        surface: '#111111',
        surfaceHover: '#1a1a1a',
        border: '#222222',
        primary: '#3b82f6',
        text: '#ededed',
        textMuted: '#888888',
      }
    },
  },
  plugins: [],
}
