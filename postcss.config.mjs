/** @type {import('postcss-load-config').Config} */
const config = {
  plugins: {
    tailwindcss: {},
    // After Tailwind, so the utilities it generates are covered too.
    "./postcss/seeded-type-grow.cjs": {},
    autoprefixer: {},
  },
};

export default config;
