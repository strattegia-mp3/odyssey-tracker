/** @type {import('postcss-load-config').Config} */
const config = {
  plugins: {
    // Tailwind CSS v4 uses @tailwindcss/postcss instead of the old tailwindcss plugin
    "@tailwindcss/postcss": {},
  },
};

export default config;
