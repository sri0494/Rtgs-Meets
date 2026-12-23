/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { brand: { DEFAULT: '#0b5f4a', dark: '#084636', light: '#e6f1ee', accent: '#e8742a' } },
      fontFamily: { sans: ['"Noto Sans Telugu"', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'] },
    },
  },
  plugins: [],
};
