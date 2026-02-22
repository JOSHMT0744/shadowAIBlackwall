/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/views/**/*.html.erb",
    "./app/helpers/**/*.rb",
    "./app/assets/stylesheets/**/*.css",
    "./app/javascript/**/*.js",
  ],
  theme: {
    extend: {
      colors: {
        "cyber-blue": "#00f3ff",
        "cyber-orange": "#ff4c00",
        "cyber-dark": "#0a0a0f",
        "panel-bg": "rgba(20, 20, 30, 0.8)",
      },
    },
  },
  plugins: [],
};
