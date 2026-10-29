/** @type {import('tailwindcss').Config} */
// dorcmeet 2026 — drop-in replacement. Token NAMES are unchanged so existing classes keep working;
// values move to the warm "dusk" ground. iris is retired (remapped to a warm tint) — see README.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#1F1517',      // app ground (was #0B0A12)
        night: '#261A1C',    // sidebar / sheets
        surface: '#2C1F21',  // cards
        card: '#36262A',     // raised cards, their chat bubbles
        line: 'rgba(255,236,220,0.12)',
        ember: { DEFAULT: '#FF6B5B', 100: '#FFF1EC', 200: '#FFD9CC', 300: '#FFB79F', 400: '#FF8F6B', 600: '#E5533F', 700: '#A8402F', 800: '#5E2620', 900: '#3A1A18' },
        gold: { DEFAULT: '#FFB547', 200: '#FFE7BD', 300: '#FFD28A', 400: '#FFC266', 600: '#E09A2E', 700: '#9C6A1E', 800: '#553A14', 900: '#2E210E' },
        // the prototype's warm neutral scale (neutral-500 = secondary text, 900 = icon tiles)
        dusk: { 100: '#FFF6EF', 200: '#F3E6DC', 300: '#E0CFC2', 400: '#C2AC9E', 500: '#9E897C', 600: '#7C695E', 700: '#5C4D46', 800: '#433632', 900: '#281D1D' },
        section: { DEFAULT: '#6A2420', glow: '#B8442F' },
        iris: '#FFB79F',     // retired purple → warm peach so leftover usages stay on-palette
        mint: '#4FE3C1',     // online / "very close" only
        mist: '#C2AC9E',     // muted text (was #A9A3C2)
        cream: '#FFF4EA',    // primary text (replaces pure white)
        cocoa: '#2A1210',    // text on ember/gold fills
      },
      fontFamily: {
        display: ['"Instrument Serif"', 'Georgia', 'serif'],
        sans: ['Geist', 'system-ui', 'sans-serif'],
      },
      borderRadius: { card: '24px' },
      boxShadow: {
        glow: '0 10px 30px -10px rgba(255,107,91,0.7)',
        card: '0 24px 60px rgba(20,6,4,0.6)',
        edge: '0 0 0 1px rgba(255,236,220,0.1), 0 12px 30px rgba(20,6,4,0.45)',
      },
      backgroundImage: {
        'ember-grad': 'linear-gradient(135deg,#FF6B5B 0%,#FF8F6B 45%,#FFB547 100%)',
        'dusk': 'radial-gradient(80% 80% at 70% 30%,#2A1A1A,#140D0E)',
      },
      keyframes: {
        shimmer: { '0%': { transform: 'translateX(-100%)' }, '100%': { transform: 'translateX(100%)' } },
        rise: { from: { opacity: '0', transform: 'translateY(18px)', filter: 'blur(4px)' } },
        pop: { '0%': { opacity: '0', transform: 'translateY(14px) scale(.9)' }, '60%': { transform: 'translateY(-2px) scale(1.02)' }, '100%': { opacity: '1', transform: 'none' } },
        ringPulse: { from: { transform: 'scale(.25)', opacity: '.9' }, to: { transform: 'scale(1)', opacity: '0' } },
        drift1: { '0%,100%': { transform: 'translate(0,0)' }, '50%': { transform: 'translate(70px,90px)' } },
        drift2: { '0%,100%': { transform: 'translate(0,0)' }, '50%': { transform: 'translate(-60px,50px)' } },
      },
      animation: {
        shimmer: 'shimmer 1s linear infinite',
        rise: 'rise .5s cubic-bezier(.2,.9,.2,1) both',
        pop: 'pop .5s cubic-bezier(.3,1.4,.5,1) both',
        'ring-pulse': 'ringPulse 2.6s ease-out infinite',
      },
    },
  },
  plugins: [],
}
