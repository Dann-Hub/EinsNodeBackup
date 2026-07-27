import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  // `_`-prefixed names are the deliberate "I know this is unused" marker,
  // most often destructuring a field off an object purely to omit it.
  // Kept in sync with backend/eslint.config.mjs.
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          ignoreRestSiblings: true,
        },
      ],
    },
  },
  // Vendored shadcn/Plate registry code (npx shadcn add @plate/editor-ai).
  // Kept as generated so future registry updates stay a clean re-add; the
  // upstream templates use `any`/`{}` liberally.
  {
    files: [
      "components/ui/**",
      "components/editor/**",
      "hooks/**",
      "app/api/ai/**",
      "lib/uploadthing.ts",
      "lib/suggestion.ts",
      "lib/block-discussion-index.ts",
      "lib/markdown-joiner-transform.ts",
    ],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-empty-object-type": "off",
      "react/display-name": "off",
      // Editor nodes render user-pasted/blob image URLs from arbitrary hosts,
      // which next/image can't take without remotePatterns for each one.
      "@next/next/no-img-element": "off",
    },
  },
]);

export default eslintConfig;
