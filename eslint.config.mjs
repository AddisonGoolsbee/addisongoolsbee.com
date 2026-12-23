import js from "@eslint/js";
import solid from "eslint-plugin-solid/configs/typescript";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "public", "src/previousVersions", "src/vendor", "secret", "test-results", "playwright-report"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      "no-empty": ["error", { allowEmptyCatch: true }],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", ignoreRestSiblings: true }],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ...solid,
    rules: {
      ...solid.rules,
      "solid/style-prop": ["error", { allowString: true }],
      // these flag props that never change after mount and lists that never change, both used on purpose here
      "solid/reactivity": "off",
      "solid/prefer-for": "off",
      "solid/components-return-once": "off",
    },
  },
  {
    files: ["tests/**", "scripts/**"],
    rules: {
      "@typescript-eslint/no-this-alias": "off",
      // Playwright only accepts a destructured first argument
      "no-empty-pattern": "off",
    },
  },
);
