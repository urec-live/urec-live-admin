/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{html,ts}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f0f7f3",
          100: "#deeee5",
          300: "#afd6c3",
          500: "#45886e",
          600: "#286b54",
          700: "#205c48",
          800: "#184637",
          950: "#102b24",
        },
        "admin-canvas": "var(--admin-canvas)",
        "admin-gold": "var(--admin-gold)",
        "admin-line": "var(--admin-line)",
        "admin-muted": "var(--admin-muted)",
      },
    },
  },
  plugins: [],
};
