const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

// LOCKED font rule (see theme.ts type.* and AGENTS.md): only named-weight
// Inter_*/Literata_* font files are loaded, so a numeric fontWeight forces
// RN to synthesize a wrong-looking weight on Android instead of picking the
// loaded file. Weight must always come from choosing the right fontFamily.
module.exports = defineConfig([
  expoConfig,
  {
    // The layer rule from AGENTS.md, enforced: imports only point downward
    // (screens → hooks | components → services → db → lib → config | types),
    // and db/ is reached only through its barrel.
    files: ["src/**", "App.tsx"],
    rules: {
      "import/no-restricted-paths": [
        "error",
        {
          zones: [
            {
              target: "./src/screens",
              from: ["./src/services", "./src/db"],
              message:
                "Screens get data through hooks, never a service or db/ (AGENTS.md → Layer dependency rule).",
            },
            {
              target: "./src/components",
              from: ["./src/screens", "./src/hooks", "./src/services", "./src/db"],
              message: "Components get data through props (AGENTS.md → Layer dependency rule).",
            },
            {
              target: "./src/hooks",
              from: ["./src/screens", "./src/components"],
              message: "Hooks never import a component or screen.",
            },
            {
              target: "./src/services",
              from: ["./src/screens", "./src/hooks", "./src/components"],
              message: "Services are framework-agnostic: no hooks, components or screens.",
            },
            {
              target: "./src/db",
              from: ["./src/screens", "./src/hooks", "./src/components", "./src/services"],
              message: "db/ imports only config, types and pure lib helpers.",
            },
            {
              target: "./src/lib",
              from: [
                "./src/screens",
                "./src/hooks",
                "./src/components",
                "./src/services",
                "./src/db",
              ],
              message: "lib imports only config, types and other lib files.",
            },
            {
              target: ["./src/config", "./src/types"],
              from: [
                "./src/screens",
                "./src/hooks",
                "./src/components",
                "./src/services",
                "./src/db",
                "./src/lib",
              ],
              message: "config and types are the foundation: they import nothing above them.",
            },
            {
              target: ["./src/hooks", "./src/services", "./App.tsx"],
              from: "./src/db",
              except: ["./index.js"],
              message: 'Import db/ only through its barrel ("../db").',
            },
          ],
        },
      ],
    },
  },
  {
    // supabase/functions is Deno code (jsr: imports), not part of the app.
    ignores: ["dist/*", "coverage/*", "supabase/functions/*"],
  },
  {
    // Jest's globals, spelled out rather than imported from the transitive
    // `globals` package. jest.mock must sit above the imports it affects and
    // mock factories use require(), so those two rules don't apply here.
    files: ["__tests__/**"],
    languageOptions: {
      globals: {
        jest: "readonly",
        describe: "readonly",
        it: "readonly",
        test: "readonly",
        expect: "readonly",
        beforeAll: "readonly",
        beforeEach: "readonly",
        afterAll: "readonly",
        afterEach: "readonly",
        Buffer: "readonly",
      },
    },
    rules: {
      "import/first": "off",
      "@typescript-eslint/no-require-imports": "off",
      // Test harness components hand their hook's result to the test by
      // assigning an outer variable; that's the point of the harness.
      "react-hooks/globals": "off",
    },
  },
  {
    // Evaluated by Node during prebuild (@bacons/apple-targets).
    files: ["targets/**/*.js"],
    languageOptions: {
      globals: { __dirname: "readonly", require: "readonly", module: "writable" },
    },
  },
  {
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "Property[key.name='fontWeight']",
          message:
            "No fontWeight — use a named-weight Inter_/Literata_ family (theme.ts). Numeric weight faux-synthesizes on Android.",
        },
      ],
      // This is the first ESLint config this repo has had. eslint-config-expo's
      // default set includes newer React Compiler-style rules that flag
      // pre-existing, unrelated patterns written before any lint gate existed:
      // - set-state-in-effect fires on the routine "load data in useEffect"
      //   shape used throughout src/hooks/ (useRecorder, useCalendarSettings, etc.).
      // - immutability false-positives on Reanimated's `sharedValue.value = …`
      //   idiom (ChatScreen.tsx and others assign to shared values by design).
      // Turned off here rather than mass-editing unrelated files as a side
      // effect of adding the fontWeight guard; revisit as its own cleanup.
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/immutability": "off",
    },
  },
]);
