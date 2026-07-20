/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // The Aether Isle palette — deep sky navy with luminous aether accents.
        abyss: '#0b1020',
        sky: '#131a30',
        panel: '#1b2440',
        aether: '#5eead4',
        gold: '#fbbf24',
        trophy: '#a78bfa',
      },
      fontFamily: {
        display: ['"Trebuchet MS"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 20px rgba(94, 234, 212, 0.35)',
      },
    },
  },
  plugins: [],
};
