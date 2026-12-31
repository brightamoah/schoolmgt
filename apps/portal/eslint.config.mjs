// @ts-check
import antfu from "@antfu/eslint-config";

import withNuxt from "./.nuxt/eslint.config.mjs";

export default withNuxt(
  antfu({
    type: "app",
    vue: true,
    typescript: {
      tsconfigRootDir: import.meta.dirname,
      parserOptions: {
        projectService: {
          allowDefaultProject: [
            "drizzle.config.ts",
            "eslint.config.mjs",
            "vitest.config.ts",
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
      "**/.nuxt/**",
      "**/.output/**",
      "**/.nitro/**",
      "**/.wrangler*/**",
      "i18n/translation-cache.json",
    ],
  }, {
    files: ["**/*.ts", "**/*.mts", "**/*.vue"],
    rules: {
      "ts/no-floating-promises": "error",
    },
  }, {
    files: [
      "app/pages/**/*.vue",
      "server/api/**/*.ts",
      "server/routes/**/*.ts",
    ],
    rules: {
      "unicorn/filename-case": "off",
    },
  }, {
    files: ["scripts/**/*.mjs"],
    rules: {
      "node/no-process-env": "off",
    },
  }, {
    rules: {
      "antfu/if-newline": "off",
      "vue/max-attributes-per-line": [
        "error",
        {
          singleline: {
            max: 1,
          },
          multiline: {
            max: 1,
          },
        },
      ],
      "ts/no-redeclare": "off",
      "vue/require-typed-ref": "error",
      "vue/block-order": [
        "error",
        {
          order: ["script", "template", "style"],
        },
      ],
      "vue/first-attribute-linebreak": [
        "error",
        {
          singleline: "beside",
          multiline: "below",
        },
      ],
      "vue/padding-line-between-tags": [
        "error",
        [
          {
            blankLine: "always",
            prev: "*",
            next: "*",
          },
        ],
      ],
      "vue/singleline-html-element-content-newline": [
        "error",
        {
          ignoreWhenNoAttributes: true,
          ignoreWhenEmpty: true,
        },
      ],
      "vue/component-name-in-template-casing": [
        "error",
        "PascalCase",
        {
          registeredComponentsOnly: true,
          ignores: [],
        },
      ],
      "vue/block-lang": [
        "error",
        {
          script: { lang: "ts" },
        },
      ],
      "vue/component-api-style": [
        "error",
        ["script-setup"],
      ],
      "vue/define-emits-declaration": ["error", "type-based"],
      "vue/define-macros-order": [
        "error",
        {
          order: ["defineProps", "defineEmits"],
        },
      ],
      "vue/new-line-between-multi-line-property": [
        "error",
        { minLineOfMultilineProperty: 2 },
      ],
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
  }, {
    rules: {
      "vue/block-order": [
        "error",
        {
          order: ["script", "template", "style"],
        },
      ],
    },
  }, {
    files: [
      "app/pages/**/*.vue",
      "server/**/*.ts",
      "scripts/**/*.mjs",
      "test/offline/**/*.mjs",
    ],
    rules: {
      "unicorn/filename-case": "off",
      "node/no-process-env": "off",
      "no-console": "off",
    },
  }),
);
