/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#3b82f6',
          600: '#2589ff',
          700: '#1d72e8',
          800: '#1b4b99',
          900: '#172554',
          950: '#0f172a',
        },
        tealcare: {
          50: '#ecfdf5',
          100: '#d1fae5',
          200: '#a7f3d0',
          300: '#6ee7b7',
          400: '#34d399',
          500: '#10b981',
          600: '#0284c7',
          700: '#0369a1',
          800: '#075985',
          900: '#0c4a6e',
        },
        skybrand: {
          50: '#f4f8ff',
          100: '#e8f1ff',
          200: '#d1e4ff',
          300: '#a8cdff',
          400: '#64a8ff',
          500: '#2589ff',
          600: '#1a6eff',
          700: '#1254d4',
        },
        surface: {
          DEFAULT: '#f4f8ff',
          subtle: '#ebf3ff',
          card: '#ffffff',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 2px 10px -2px rgba(37, 137, 255, 0.08), 0 1px 3px 0 rgba(15, 23, 42, 0.04)',
        elevated: '0 14px 36px -8px rgba(37, 137, 255, 0.16), 0 4px 14px -2px rgba(15, 23, 42, 0.05)',
        skybtn: '0 8px 20px -4px rgba(37, 137, 255, 0.42)',
      },
    },
  },
  plugins: [],
};
