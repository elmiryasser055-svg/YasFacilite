// postcss.config.js
// CommonJS — متوافق مع Windows (package.json بدون "type": "module").
// Vite يقبل module.exports بجانب export default.
module.exports = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};
