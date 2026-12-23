import type { OxlintConfig } from 'oxlint';

import { configs } from 'eslint-plugin-perfectionist';

const MAX_FUNCTION_LINES = 150;
const MAX_STATEMENTS = 50;
const MAX_PARAMETERS = 4;

export default {
  categories: {
    correctness: 'error',
    nursery: 'error',
    pedantic: 'error',
    perf: 'error',
    restriction: 'error',
    style: 'error',
    suspicious: 'error',
  },
  env: {
    builtin: true,
  },
  ignorePatterns: ['dist', 'node_modules'],
  jsPlugins: ['eslint-plugin-perfectionist'],
  options: {
    denyWarnings: true,
    reportUnusedDisableDirectives: 'error',
    typeAware: true,
  },
  overrides: [
    {
      env: {
        browser: true,
      },
      files: ['src/app/**'],
    },
    {
      env: {
        node: true,
      },
      files: ['src/server/**', 'rspack/**', 'tests/**', '*.mjs', '*.ts'],
    },
    {
      env: {
        browser: true,
        node: true,
        vue: true,
      },
      files: ['**/*.vue'],
      rules: {
        // Keep component APIs small while allowing explicit data and style variants.
        'vue/max-props': ['error', { maxProps: 5 }],
      },
    },
    {
      files: ['src/server/**', 'rspack/**', 'tests/**', '*.mjs', '*.ts'],
      rules: {
        // Server and build tooling can import Node.js built-in modules.
        'import/no-nodejs-modules': 'off',
      },
    },
    {
      files: ['src/server/**'],
      rules: {
        'unicorn/no-process-exit': 'off',
      },
    },
    {
      files: ['**/*.d.ts'],
      rules: {
        // Ambient declarations may intentionally have no top-level import or export.
        'import/unambiguous': 'off',
      },
    },
    {
      files: ['**/*.config.*', 'rspack/config.{browser,server,single}.ts'],
      rules: {
        'import/no-default-export': 'off',
      },
    },
  ],
  plugins: ['typescript', 'oxc', 'import', 'vue', 'node', 'promise', 'unicorn'],
  rules: {
    ...configs['recommended-natural'].rules,
    curly: ['error', 'multi-line'],
    'func-style': ['error', 'declaration'],
    // Require names of at least two characters, with these conventional exceptions.
    'id-length': [
      'error',
      {
        exceptions: ['_', 'z', 'T'],
      },
    ],
    'import/no-named-export': 'off',
    'import/no-namespace': 'off',
    'import/no-relative-parent-imports': 'off',
    'import/no-unassigned-import': [
      'error',
      {
        allow: ['**/*.css'],
      },
    ],
    'import/prefer-default-export': 'off',
    'max-lines-per-function': [
      'error',
      {
        max: MAX_FUNCTION_LINES,
        skipBlankLines: true,
        skipComments: true,
      },
    ],
    'max-params': ['error', MAX_PARAMETERS],
    'max-statements': ['error', MAX_STATEMENTS],
    'no-duplicate-imports': [
      'error',
      {
        allowSeparateTypeImports: true,
      },
    ],
    'no-magic-numbers': [
      'error',
      {
        ignore: [-1, 0, 1, 200, 302, 404, 500],
        ignoreArrayIndexes: true,
        ignoreDefaultValues: true,
      },
    ],
    // Prefer the native Unicorn equivalents when rules overlap.
    'no-negated-condition': 'off',
    'no-nested-ternary': 'off',
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            message:
              'Use an alias instead of importing up two or more directories.',
            regex: String.raw`^(?:\./)*\.\./\.\.(?:/|$)`,
          },
        ],
      },
    ],
    // These bans conflict with Unicorn's preferred syntax.
    'no-ternary': 'off',
    'no-undefined': 'off',
    'node/no-top-level-await': 'off',
    'one-var': ['error', 'never'],
    'oxc/no-async-await': 'off',
    // Express 5 forwards rejected async handlers to error middleware.
    'oxc/no-async-endpoint-handlers': 'off',
    'oxc/no-barrel-file': 'off',
    'oxc/no-optional-chaining': 'off',
    'oxc/no-rest-spread-properties': 'off',
    // Declare functions before their callers; sort independent declarations naturally.
    'perfectionist/sort-modules': [
      'error',
      {
        customGroups: [
          {
            fallbackSort: { type: 'natural' },
            groupName: 'function',
            selector: 'function',
            type: 'usage',
          },
        ],
        type: 'natural',
      },
    ],
    // Allow promise chains for background tasks and callback-based APIs.
    'promise/prefer-await-to-callbacks': 'off',
    'promise/prefer-await-to-then': 'off',
    // Perfectionist owns ordering.
    'sort-imports': 'off',
    'sort-keys': 'off',
    'sort-vars': 'off',
    'typescript/array-type': [
      'error',
      {
        default: 'generic',
      },
    ],
    'typescript/explicit-function-return-type': 'off',
    'typescript/explicit-module-boundary-types': 'off',
    'typescript/no-confusing-void-expression': [
      'error',
      { ignoreArrowShorthand: true },
    ],
    // Reject guards that types prove redundant, including type predicates.
    'typescript/no-unnecessary-condition': [
      'error',
      { checkTypePredicates: true },
    ],
    // Prefer constructor parameter properties over separate fields and assignments.
    'typescript/parameter-properties': [
      'error',
      {
        prefer: 'parameter-property',
      },
    ],
    'typescript/prefer-readonly-parameter-types': 'off',
    // Returning a promise does not require async; require-await checks async bodies.
    'typescript/promise-function-async': 'off',
    'typescript/strict-boolean-expressions': 'off',
    'typescript/strict-void-return': 'off',
  },
} satisfies OxlintConfig;
