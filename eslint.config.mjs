import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // Financial core math stays in bigint; only display.ts may convert to numbers.
  {
    files: ["src/lib/money/**/*.ts"],
    ignores: ["src/lib/money/display.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        {
          name: "parseFloat",
          message: "Money values must use exact bigint parsing.",
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.name='Number']",
          message:
            "Do not convert financial values to number outside display.ts.",
        },
        {
          selector: "CallExpression[callee.object.name='Math']",
          message: "Do not use floating-point Math for financial values.",
        },
        {
          selector: "CallExpression[callee.property.name='toFixed']",
          message: "toFixed is display-only and belongs in display.ts.",
        },
      ],
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);
