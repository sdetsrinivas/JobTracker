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
test("dates stay tab-separated and inserting before a section end retains one break", async () => {
  const zip = new JSZip();
  zip.file(
    "word/document.xml",
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:sectPr/></w:pPr><w:r><w:t>QA</w:t><w:tab/><w:t>2025</w:t><w:br/><w:t>Canada</w:t></w:r></w:p></w:body></w:document>',
  );
  const doc = await template(await zip.generateAsync({ type: "nodebuffer" }));
  assert.equal(doc.lines[0].text, "QA\t2025\nCanada");
  const result = await doc.render([
    { id: 0, replacement: "QA Lead\t2025\nCanada", after: ["New detail"] },
  ]);
  const updated = await JSZip.loadAsync(result);
  const xml = await updated.file("word/document.xml").async("string");
  assert.equal(xml.match(/<w:sectPr/g)?.length, 1);
  assert(xml.indexOf("QA Lead") < xml.indexOf("<w:sectPr"));
  assert.equal((await template(result)).lines[0].text, "QA Lead\t2025\nCanada");
});
