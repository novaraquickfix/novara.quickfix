/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        sky: {
          50:  '#f0f9ff',
          100: '#e0f2fe',
          200: '#bae6fd',
          300: '#7dd3fc',
          400: '#38bdf8',
          500: '#0ea5e9',
          600: '#0284c7',
          700: '#0369a1',
          800: '#075985',
          900: '#0c4a6e',
        },
        brand: {
          DEFAULT: '#38BDF8',
          light: '#BAE6FD',
          dark: '#0EA5E9',
          50: '#F0F9FF',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
        '4xl': '2rem',
      },
      animation: {
        'fade-in':       'fadeIn 0.4s ease-out forwards',
        'slide-up':      'slideUp 0.4s ease-out forwards',
        'slide-down':    'slideDown 0.3s ease-out forwards',
        'scale-in':      'scaleIn 0.3s ease-out forwards',
        'pulse-slow':    'pulse 3s ease-in-out infinite',
        'bounce-slow':   'bounce 2s ease-in-out infinite',
        'shimmer':       'shimmer 1.5s infinite',
        'float':         'float 3s ease-in-out infinite',
      },
      keyframes: {
        fadeIn:   { from: { opacity: '0' },                   to: { opacity: '1' } },
        slideUp:  { from: { opacity: '0', transform: 'translateY(20px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        slideDown:{ from: { opacity: '0', transform: 'translateY(-20px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        scaleIn:  { from: { opacity: '0', transform: 'scale(0.9)' }, to: { opacity: '1', transform: 'scale(1)' } },
        shimmer:  { '0%': { backgroundPosition: '-200% 0' }, '100%': { backgroundPosition: '200% 0' } },
        float:    { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-10px)' } },
      },
      boxShadow: {
        'card':    '0 2px 16px 0 rgba(56,189,248,0.10)',
        'card-lg': '0 8px 32px 0 rgba(56,189,248,0.18)',
        'btn':     '0 4px 14px 0 rgba(56,189,248,0.40)',
      },
      backgroundImage: {
        'gradient-brand': 'linear-gradient(135deg, #38BDF8 0%, #0EA5E9 100%)',
        'gradient-hero':  'linear-gradient(135deg, #EFF9FF 0%, #BAE6FD 50%, #EFF9FF 100%)',
      },
    },
  },
  plugins: [],
};

