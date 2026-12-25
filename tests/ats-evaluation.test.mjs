import test from "node:test";
import assert from "node:assert/strict";
import { check, DEFAULT_POLICY } from "@veriworkly/ats-engine";

const jobDescription = `Requirements
- Playwright and TypeScript
- Selenium
- Java
- REST Assured
- 5+ years of QA experience
Preferred
- JMeter and k6
- Docker
Benefits
- Free lunch`;

for (const city of ["Toronto, ON", "Boston, MA"]) {
  test("Local ATS evaluation · " + city, () => {
    const text = `Morgan Example
${city}
QA Engineer
Skills
Playwright, JavaScript, TypeScript, Selenium
Experience
Example Labs 2022 - 2025
- Built Playwright tests for REST APIs.
- No experience with Docker.`;
    const score = () =>
      check(text, DEFAULT_POLICY, {
        jobDescription,
        now: new Date("2026-12-01"),
      });
    const result = score();
    assert.deepEqual(result, score());
    const requirement = (term) =>
      result.requirements.find((r) => r.text.includes(term));
    assert.equal(requirement("Java").status, "missing");
    assert.equal(requirement("Selenium").importance, "required");
    assert.equal(requirement("JMeter").importance, "preferred");
    assert.equal(requirement("REST Assured").status, "partial");
    assert(!result.missingKeywords.includes("lunch"));
    // Characterize limitations so they can be re-evaluated on upgrade.
    assert.equal(requirement("Docker").status, "met");
    assert(!result.missingKeywords.includes("k6"));
    assert.equal(requirement("Selenium").status, "met");
    assert.equal(requirement("5+ years").status, "partial");
  });
}
