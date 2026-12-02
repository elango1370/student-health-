/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Figtree', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      colors: { ink: { 800: '#133438', 900: '#0d2629', 950: '#081a1c' } },
    },
  },
  plugins: [],
};
