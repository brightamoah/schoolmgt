// @ts-check
import antfu from "@antfu/eslint-config";

export default antfu(
  {
    type: "app",
    vue: false,
    typescript: {
      tsconfigRootDir: import.meta.dirname,
      parserOptions: {
        projectService: {
          allowDefaultProject: [
            "drizzle.config.ts",
            "eslint.config.mjs",
          ],
          defaultProject: "tsconfig.json",
        },
      },
    },
    formatters: true,
    stylistic: {
      indent: 2,
      semi: true,
      quotes: "double",
    },
    ignores: [
      ".pnpm-store/**",
      "**/migrations/*",
      ".github/**",
      "**/dist/**",
      ".turbo/**",
      "docs/**",
      "**/*.md",
      "**/.nuxt/**",
      "**/.output/**",
      "**/.nitro/**",
      "**/.wrangler*/**",
      "apps/portal/**",
    ],
  },
  {
    files: ["**/*.ts", "**/*.mts"],
    rules: {
      "ts/no-floating-promises": "error",
    },
  },
  {
    files: [
      "packages/database/src/seed.ts",
      "packages/database/src/doctor.ts",
      "packages/database/src/rlsCheck.ts",
      "packages/database/drizzle.config.ts",
      "scripts/**/*.mjs",
    ],
    rules: {
      "node/no-process-env": "off",
    },
  },
  {
    rules: {
      "antfu/if-newline": "off",
      "ts/no-redeclare": "off",
      "ts/consistent-type-definitions": ["off"],
      "no-console": ["warn"],
      "antfu/no-top-level-await": ["off"],
      "node/prefer-global/process": ["off"],
      "node/no-process-env": ["error"],
      "antfu/top-level-functions": ["off"],
      "perfectionist/sort-imports": ["error"],
      "unicorn/filename-case": [
        "error",
        {
          case: "camelCase",
          ignore: ["README.md", "pnpm-workspace.yaml"],
        },
      ],
      "nonblock-statement-body-position": ["error", "beside"],
      "dot-notation": "off",
    },
  },
  {
    files: [
      "services/**/routes/**/*.ts",
      "services/*/scripts/**/*.mjs",
      "services/notification/src/utils/mailer.ts",
      "packages/database/src/seed.ts",
      "packages/database/src/doctor.ts",
      "packages/database/src/rlsCheck.ts",
      "packages/database/drizzle.config.ts",
      "packages/domain-kit/**",
      "scripts/**/*.mjs",
    ],
    rules: {
      "unicorn/filename-case": "off",
      "node/no-process-env": "off",
      "dot-notation": "off",
      "no-console": "off",
    },
  },
);
