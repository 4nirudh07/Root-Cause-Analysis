/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Helvetica Neue"',
          'Helvetica',
          'Arial',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'sans-serif',
        ],
        mono: [
          '"IBM Plex Mono"',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
      colors: {
        canvas: {
          light: '#F4F5F7',
          dark: '#0B0F17',
        },
        surface: {
          light: '#FFFFFF',
          dark: '#111827',
          subtle: '#F8F9FB',
          'dark-subtle': '#161F30',
        },
        line: {
          light: '#E2E8F0',
          strong: '#CBD5E1',
          dark: '#1E293B',
          'dark-strong': '#334155',
        },
        ink: {
          primary: '#0F172A',
          secondary: '#475569',
          muted: '#64748B',
          'dark-primary': '#F1F5F9',
          'dark-secondary': '#94A3B8',
          'dark-muted': '#64748B',
        },
        accent: {
          DEFAULT: '#0F5C6E',
          hover: '#0B4654',
          soft: '#EDF6F8',
          dark: '#4FB3C8',
          'dark-soft': '#0E242B',
        },
        signal: {
          DEFAULT: '#C82829',
          hover: '#A61F20',
          soft: '#FEF2F2',
          dark: '#F87171',
          'dark-soft': '#2A1215',
        },
        ochre: {
          DEFAULT: '#B45309',
          soft: '#FFFBEB',
          dark: '#FBBF24',
          'dark-soft': '#261A0B',
        },
        pass: {
          DEFAULT: '#157347',
          soft: '#EFFAF3',
          dark: '#4ADE80',
          'dark-soft': '#0D2419',
        },
      },
      boxShadow: {
        panel: '0 1px 2px 0 rgba(15, 23, 42, 0.04)',
        'panel-dark': '0 1px 2px 0 rgba(0, 0, 0, 0.35)',
        float: '0 8px 24px -6px rgba(15, 23, 42, 0.14)',
      },
      animation: {
        'row-reveal': 'rowReveal 0.32s cubic-bezier(0.22, 1, 0.36, 1) both',
        'view-enter': 'viewEnter 0.24s cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-in': 'fadeIn 0.2s ease-out both',
      },
      keyframes: {
        rowReveal: {
          '0%': { opacity: 0, transform: 'translateX(-6px)' },
          '100%': { opacity: 1, transform: 'translateX(0)' },
        },
        viewEnter: {
          '0%': { opacity: 0, transform: 'translateY(6px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' },
        },
        fadeIn: {
          '0%': { opacity: 0 },
          '100%': { opacity: 1 },
        },
      },
    },
  },
  plugins: [],
};
