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
    ".studio-test-dist/**",
    "i18n-preview-source/**",
    "next-env.d.ts",
    // Vendored audited wasm loader: byte-identical to the canonical
    // engine source in the private home; not hand-edited site code.
    "app/(english)/run/wasm/**",
  ]),
]);

export default eslintConfig;
