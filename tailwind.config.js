/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Baloo 2"', 'Nunito', 'system-ui', 'sans-serif'],
        body: ['"Baloo 2"', 'Nunito', 'system-ui', 'sans-serif'],
      },
      colors: {
        night: {
          900: '#100a2b',
          800: '#181040',
          700: '#221458',
          600: '#2e1a6e',
          500: '#3b2288',
        },
        grape: {
          600: '#7c3aed',
          500: '#8b5cf6',
          400: '#a78bfa',
          300: '#c4b5fd',
        },
        gold: {
          600: '#c8860d',
          500: '#e8a713',
          400: '#f5c02b',
          300: '#ffd964',
          200: '#ffe89b',
          100: '#fff6d8',
        },
        cream: {
          100: '#fffaf0',
          200: '#fdf3e3',
          300: '#f8e9c8',
          400: '#f0d9a8',
        },
        candy: {
          orange: '#f97316',
          orangeDark: '#ea580c',
          pink: '#f0568c',
          green: '#22c55e',
          greenDark: '#16a34a',
          red: '#ef4444',
          redDark: '#dc2626',
          blue: '#3b82f6',
        },
      },
      boxShadow: {
        button: '0 5px 0 0 rgba(0,0,0,0.28), 0 10px 18px -6px rgba(0,0,0,0.55)',
        panel: '0 18px 40px -18px rgba(0,0,0,0.75)',
        glow: '0 0 24px rgba(168,85,247,0.55)',
        goldglow: '0 0 22px rgba(245,192,43,0.45)',
      },
      keyframes: {
        floaty: {
          '0%,100%': { transform: 'translateY(0) rotate(0deg)' },
          '50%': { transform: 'translateY(-10px) rotate(-1.2deg)' },
        },
        popIn: {
          '0%': { opacity: '0', transform: 'scale(0.82) translateY(14px)' },
          '60%': { opacity: '1', transform: 'scale(1.03) translateY(0)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        fadeIn: { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        twinkle: {
          '0%,100%': { opacity: '0.35', transform: 'scale(0.85)' },
          '50%': { opacity: '1', transform: 'scale(1.15)' },
        },
        floatStar: {
          '0%': { transform: 'translateY(0) rotate(0)', opacity: '0.85' },
          '100%': { transform: 'translateY(-24px) rotate(35deg)', opacity: '0' },
        },
        cardFlip: {
          '0%': { transform: 'rotateY(0deg) scale(1)' },
          '50%': { transform: 'rotateY(90deg) scale(1.04)' },
          '100%': { transform: 'rotateY(0deg) scale(1)' },
        },
        cardIn: {
          '0%': { opacity: '0', transform: 'translateY(44px) rotate(-8deg) scale(0.8)' },
          '70%': { opacity: '1', transform: 'translateY(-6px) rotate(2deg) scale(1.04)' },
          '100%': { opacity: '1', transform: 'translateY(0) rotate(0) scale(1)' },
        },
        shake: {
          '0%,100%': { transform: 'translateX(0)' },
          '20%': { transform: 'translateX(-7px) rotate(-1deg)' },
          '40%': { transform: 'translateX(7px) rotate(1deg)' },
          '60%': { transform: 'translateX(-4px)' },
          '80%': { transform: 'translateX(4px)' },
        },
        pulseGlow: {
          '0%,100%': { boxShadow: '0 0 0 0 rgba(245,192,43,0.55)' },
          '50%': { boxShadow: '0 0 0 12px rgba(245,192,43,0)' },
        },
        driftUp: {
          '0%': { opacity: '1', transform: 'translateY(0) scale(1)' },
          '100%': { opacity: '0', transform: 'translateY(-64px) scale(1.3)' },
        },
        spinSlow: { to: { transform: 'rotate(360deg)' } },
      },
      animation: {
        floaty: 'floaty 5s ease-in-out infinite',
        'floaty-slow': 'floaty 7.5s ease-in-out infinite',
        popIn: 'popIn 320ms cubic-bezier(0.22,1.3,0.5,1) both',
        fadeIn: 'fadeIn 260ms ease-out both',
        twinkle: 'twinkle 2.6s ease-in-out infinite',
        cardFlip: 'cardFlip 420ms ease-in-out',
        cardIn: 'cardIn 520ms cubic-bezier(0.22,1.2,0.4,1) both',
        shake: 'shake 480ms ease-in-out',
        pulseGlow: 'pulseGlow 1.8s ease-out infinite',
        driftUp: 'driftUp 900ms ease-out forwards',
        spinSlow: 'spinSlow 14s linear infinite',
      },
    },
  },
  plugins: [],
}
