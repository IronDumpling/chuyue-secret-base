/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './content/**/*.{md,mdx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // The folder stack's closed card in dark mode, one step lighter than the page
        // (components/shared/folder-stack/FolderStack.tsx).
        folder: { DEFAULT: '#18202d', hover: '#1d2636' },
        primary: {
          50: '#f0f9ff',
          100: '#e0f2fe',
          200: '#bae6fd',
          300: '#7dd3fc',
          400: '#38bdf8',
          500: '#0ea5e9',
          600: '#0284c7',
          700: '#0369a1',
          800: '#075985',
          900: '#0c4a6e',
        },
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
      },
      // Motion tokens. The same values live in globals.css as --ease-* / --dur-* so scripts can read them.
      transitionTimingFunction: {
        ios: 'cubic-bezier(0.2, 0, 0, 1)',
        spring: 'cubic-bezier(0.32, 1.2, 0.4, 1)',
      },
      transitionDuration: {
        fast: '150ms',
        base: '250ms',
        slow: '350ms',
      },
      // Used with `motion-safe:` so they switch off for visitors who asked for less motion.
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
      },
      animation: {
        'fade-in': 'fade-in 200ms cubic-bezier(0.2, 0, 0, 1) both',
      },
    },
  },
  plugins: [],
}

