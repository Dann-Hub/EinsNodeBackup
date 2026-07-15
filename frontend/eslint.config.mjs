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
    },
  },
]);

export default eslintConfig;
