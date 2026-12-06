/**
 * @jest-environment node
 */
import { ESLint } from "eslint";

// The repo's own flat config, passed in rather than discovered, so ESLint
// doesn't need a dynamic import() of the config file under Jest's VM.
const config = require("../eslint.config.js");

// Jest runs from the repo root (its rootDir).
const ROOT = process.cwd();
const RULE = "import/no-restricted-paths";

// Linting as a file in a given folder; the file itself needn't exist, only
// the modules it imports do.
async function restrictedImports(filePath: string, code: string): Promise<string[]> {
  const eslint = new ESLint({ cwd: ROOT, overrideConfigFile: true, overrideConfig: config });
  const [result] = await eslint.lintText(code, { filePath: `${ROOT}/${filePath}` });
  return result.messages.filter((m) => m.ruleId === RULE).map((m) => m.message);
}

describe("layer rule: screens", () => {
  jest.setTimeout(30000);

  it("fails a screen that imports a service", async () => {
    const errors = await restrictedImports(
      "src/screens/LayerProbeScreen.tsx",
      'import { notesRepository } from "../services/notesRepository";\nexport const x = notesRepository;\n',
    );

    expect(errors).toHaveLength(1);
  });

  it("fails a screen that imports db/, even through its barrel", async () => {
    const errors = await restrictedImports(
      "src/screens/LayerProbeScreen.tsx",
      'import { getNote } from "../db";\nexport const x = getNote;\n',
    );

    expect(errors).toHaveLength(1);
  });

  it("allows a screen that imports a hook, a component and lib", async () => {
    const errors = await restrictedImports(
      "src/screens/LayerProbeScreen.tsx",
      [
        'import { useNotesList } from "../hooks/useNotesList";',
        'import { Tag } from "../components/Tag";',
        'import { planNoteEntry } from "../lib/noteEntryPlan";',
        "export const x = [useNotesList, Tag, planNoteEntry];",
        "",
      ].join("\n"),
    );

    expect(errors).toEqual([]);
  });
});

describe("layer rule: db barrel, unchanged for hooks", () => {
  jest.setTimeout(30000);

  it("allows a hook to import db/ through its barrel", async () => {
    const errors = await restrictedImports(
      "src/hooks/useLayerProbe.ts",
      'import { getNote } from "../db";\nexport const x = getNote;\n',
    );

    expect(errors).toEqual([]);
  });

  it("fails a hook that reaches into a db/ submodule", async () => {
    const errors = await restrictedImports(
      "src/hooks/useLayerProbe.ts",
      'import { getNote } from "../db/notesRead";\nexport const x = getNote;\n',
    );

    expect(errors).toHaveLength(1);
  });
});
