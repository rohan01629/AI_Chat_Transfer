/** @type {import("prettier").Config} */
module.exports = {
  semi: false,
  singleQuote: false,
  trailingComma: "none",
  printWidth: 88,
  plugins: [
    "@ianvs/prettier-plugin-sort-imports",
    "prettier-plugin-tailwindcss"
  ],
  importOrder: ["^react", "^@plasmohq", "^~/(.*)$", "^[./]"]
}
