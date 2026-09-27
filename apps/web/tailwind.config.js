/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: 'var(--color-background)',
        surface: 'var(--color-surface)',
        surfaceHover: 'var(--color-surface-hover)',
        border: 'var(--color-border)',
        primary: 'var(--color-primary)',
        text: 'var(--color-text)',
        textMuted: 'var(--color-text-muted)',
        sidebar: {
          bg: 'var(--color-sidebar-bg)',
          border: 'var(--color-sidebar-border)',
          text: 'var(--color-sidebar-text)',
          muted: 'var(--color-sidebar-text-muted)',
          active: 'var(--color-sidebar-active)',
        }
      }
    },
  },
  plugins: [],
}
