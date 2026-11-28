import type { Config } from 'tailwindcss';

export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { 50: '#ecf8f3', 100: '#d0eee1', 200: '#a3dcc4', 400: '#3fae85', 500: '#14966a', 600: '#0b7a55', 700: '#0b6b4f', 800: '#0a5440', 900: '#083f31' },
        ink: { DEFAULT: '#14211c', soft: '#4b5a54', faint: '#8a9792' },
        spark: '#f5b301',
      },
      fontFamily: { sans: ['var(--font-sans)', 'system-ui', 'sans-serif'] },
      boxShadow: { card: '0 1px 2px rgba(16,40,30,.06), 0 4px 16px rgba(16,40,30,.06)' },
    },
  },
  plugins: [],
} satisfies Config;
