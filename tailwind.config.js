/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0B0A12',
        night: '#12101C',
        surface: '#181526',
        card: '#201C32',
        line: 'rgba(255,255,255,0.08)',
        ember: '#FF6B5B',
        gold: '#FFB547',
        iris: '#8B7CFF',
        mint: '#4FE3C1',
        mist: '#A9A3C2',
      },
      fontFamily: {
        display: ['"Instrument Serif"', 'Georgia', 'serif'],
        sans: ['Manrope', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 10px 40px -10px rgba(255,107,91,0.55)',
        card: '0 20px 60px -20px rgba(0,0,0,0.7)',
      },
      backgroundImage: {
        'ember-grad': 'linear-gradient(135deg,#FF6B5B 0%,#FF8F6B 45%,#FFB547 100%)',
        'iris-grad': 'linear-gradient(135deg,#8B7CFF 0%,#C27CFF 100%)',
      },
      keyframes: {
        shimmer: { '0%': { backgroundPosition: '-200% 0' }, '100%': { backgroundPosition: '200% 0' } },
      },
      animation: { shimmer: 'shimmer 2.2s linear infinite' },
    },
  },
  plugins: [],
}
