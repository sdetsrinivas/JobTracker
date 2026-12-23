import test from "node:test";
import assert from "node:assert/strict";
import { Document, Paragraph, TextRun, Packer, Footer } from "docx";
import JSZip from "jszip";
import { template } from "../word-template.mjs";

test("Word edits preserve centered contact block, inline styles, bullets and document parts", async () => {
  const centered = (text) =>
    new Paragraph({
      alignment: "center",
      children: [new TextRun({ text, color: "562789", font: "Georgia" })],
    });
  const original = await Packer.toBuffer(
    new Document({
      sections: [
        {
          footers: {
            default: new Footer({
              children: [new Paragraph("Example footer")],
            }),
          },
          children: [
            centered("Morgan Example"),
            centered("Toronto, Canada"),
            new Paragraph({
              children: [
                new TextRun({ text: "Skills: ", bold: true }),
                new TextRun({ text: "Playwright", italics: true }),
              ],
            }),
            new Paragraph({
              bullet: { level: 0 },
              children: [new TextRun({ text: "Tested APIs", color: "113355" })],
            }),
            new Paragraph("Remove this"),
          ],
        },
      ],
    }),
  );
  const doc = await template(original);
  const result = await doc.render([
    { id: 2, replacement: "Skills: Playwright and Java", after: [] },
    { id: 3, replacement: null, after: ["Tested web apps"] },
    { id: 4, replacement: "", after: [] },
  ]);
  const old = await JSZip.loadAsync(original),
    updated = await JSZip.loadAsync(result);
  for (const part of [
    "word/footer1.xml",
    "word/styles.xml",
    "word/numbering.xml",
    "word/_rels/document.xml.rels",
  ]) {
    assert.equal(
      await old.file(part).async("string"),
      await updated.file(part).async("string"),
    );
  }
  const xml = await updated.file("word/document.xml").async("string");
  assert.equal(xml.match(/<w:jc w:val="center"/g)?.length, 2);
  assert.equal(xml.match(/w:val="562789"/g)?.length, 2);
  assert.equal(xml.match(/w:val="113355"/g)?.length, 2);
  assert.equal(xml.match(/<w:numPr>/g)?.length, 2);
  assert.match(xml, /Playwright and Java/);
  assert.doesNotMatch(xml, /Remove this/);
  assert.equal((await template(original)).lines.at(-1).text, "Remove this");
});
