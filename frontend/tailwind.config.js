/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        canvas: {
          light: '#F6F6F3',
          dark: '#0D0F11',
        },
        surface: {
          light: '#FFFFFF',
          dark: '#131619',
        },
        line: {
          light: '#DFDFD9',
          dark: '#25292F',
        },
        signal: {
          DEFAULT: '#C2362B',
          soft: '#FBF1F0',
        },
        tealx: {
          DEFAULT: '#0E6B6B',
          soft: '#EDF5F5',
        },
        ochre: {
          DEFAULT: '#9E5E0E',
          soft: '#FAF4EA',
        },
        pass: {
          DEFAULT: '#1D6B44',
          soft: '#EEF6F1',
        },
      },
      animation: {
        'row-reveal': 'rowReveal 0.35s cubic-bezier(0.2, 0.7, 0.2, 1) both',
        'view-enter': 'viewEnter 0.22s ease-out both',
      },
      keyframes: {
        rowReveal: {
          '0%': { opacity: 0, transform: 'translateX(-6px)' },
          '100%': { opacity: 1, transform: 'translateX(0)' },
        },
        viewEnter: {
          '0%': { opacity: 0, transform: 'translateY(4px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
};
