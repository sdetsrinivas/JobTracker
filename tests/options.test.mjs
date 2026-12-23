import test from "node:test";
import assert from "node:assert/strict";
import { coverage, generationFlags } from "../resume.mjs";
test("ATS coverage excludes editorial feedback and duplicate excerpts", () => {
  const result = coverage(
    {
      matched: ["Web testing", "web testing"],
      missing: [
        "API tests",
        "Requested addition requires supporting master resume evidence: JMeter and k6",
        "Web testing",
      ],
    },
    "Web testing and API tests",
  );
  assert.deepEqual(result, {
    matched: ["Web testing"],
    missing: ["API tests"],
  });
});
test("Codex flags use only available models and compatible effort levels", () => {
  const choices = [{ id: "gpt-6.2-sol", levels: ["medium"] }];
  assert.deepEqual(generationFlags({}, choices), []);
  assert.deepEqual(
    generationFlags({ model: "gpt-6.2-sol", effort: "medium" }, choices),
    ["--model", "gpt-6.2-sol", "--effort", "medium"],
  );
  assert.throws(() => generationFlags({ model: "unavailable" }, choices));
  assert.throws(() =>
    generationFlags({ model: "gpt-6.2-sol", effort: "persistent" }, choices),
  );
});
