/** @type {import('tailwindcss').Config} */
const v = (n) => `rgb(var(--${n}) / <alpha-value>)`;
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: '#059669', dark: '#047857', ink: v('p-ink'), 50: v('p50'), 100: v('p100'), 200: v('p200') },
        ink: v('ink'), muted: v('muted'), line: v('line'), surface: v('surface'), card: v('card'),
        slate: { 50: v('s50'), 100: v('s100'), 200: v('s200'), 300: v('s300'), 400: v('s400') },
        success: '#16A34A', warning: '#F59E0B', danger: '#DC2626',
      },
      boxShadow: {
        soft: '0 1px 2px rgba(15,23,42,.04), 0 4px 16px rgba(15,23,42,.05)',
        pop: '0 20px 50px rgba(15,23,42,.18)',
      },
      fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'] },
      keyframes: {
        pop: { '0%': { transform: 'scale(1)' }, '40%': { transform: 'scale(.96)' }, '100%': { transform: 'scale(1)' } },
        fade: { from: { opacity: '0' }, to: { opacity: '1' } },
        rise: { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
      },
      animation: { pop: 'pop .35s ease', fade: 'fade .15s ease', rise: 'rise .2s ease' },
    },
  },
  plugins: [],
};
