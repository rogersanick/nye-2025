/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      // Pigments of a blue-green landscape painting.
      colors: {
        deep: '#04202b',
        night: '#08303d',
        azurite: '#1d4a86',
        silk: '#f2e6cc',
        ink: '#122430',
        gold: '#e0ae4c',
        lantern: '#f79a5e',
        cinnabar: '#b23220',
      },
      fontFamily: {
        display: ['Almendra', 'Georgia', 'serif'],
        body: ['"Alegreya Sans"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
