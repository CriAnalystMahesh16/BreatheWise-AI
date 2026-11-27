/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        aqi: {
          good: '#10B981',       // Green
          moderate: '#F59E0B',   // Yellow/Amber
          sensitive: '#F97316',  // Orange
          unhealthy: '#EF4444',  // Red
          veryUnhealthy: '#8B5CF6', // Purple
          hazardous: '#7F1D1D'   // Maroon/Dark Red
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
