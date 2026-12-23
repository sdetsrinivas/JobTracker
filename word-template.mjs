import JSZip from "jszip";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import { diffWordsWithSpace } from "diff";

const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const children = (node, tag) =>
  Array.from(node.getElementsByTagNameNS(ns, tag));
const textNodes = (p) => children(p, "t");
const text = (p) =>
  textNodes(p)
    .map((n) => n.textContent)
    .join("");

// Route unchanged words back to their original Word runs, retaining inline styling.
function rewrite(p, value) {
  const nodes = textNodes(p);
  const source = text(p);
  if (value === source) return;
  const output = nodes.map(() => "");
  let index = 0,
    offset = 0;
  for (const part of diffWordsWithSpace(source, value)) {
    for (const char of part.value) {
      while (
        index < nodes.length - 1 &&
        offset >= nodes[index].textContent.length
      ) {
        index++;
        offset = 0;
      }
      if (!part.removed) output[index] += char;
      if (!part.added) offset += char.length;
    }
  }
  nodes.forEach((n, i) => {
    if (n.textContent === output[i]) return;
    n.textContent = output[i];
    n.setAttributeNS(
      "http://www.w3.org/XML/1998/namespace",
      "xml:space",
      "preserve",
    );
  });
}

// Clone only paragraph and run properties. Never duplicate bookmarks, links or drawing IDs.
function sibling(p, value) {
  const doc = p.ownerDocument;
  const next = doc.createElementNS(ns, "w:p");
  const props = children(p, "pPr")[0];
  if (props) next.appendChild(props.cloneNode(true));
  const run = doc.createElementNS(ns, "w:r");
  const rPr = children(
    textNodes(p).find((n) => n.textContent.trim()).parentNode,
    "rPr",
  )[0];
  if (rPr) run.appendChild(rPr.cloneNode(true));
  const t = doc.createElementNS(ns, "w:t");
  t.textContent = value;
  run.appendChild(t);
  next.appendChild(run);
  return next;
}

export async function template(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const xml = await zip.file("word/document.xml").async("string");
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const paragraphs = children(doc, "p").filter(
    (p) => !children(p, "p").length && text(p).trim(),
  );
  if (!paragraphs.length)
    throw Error("No editable paragraphs in this Word file.");
  const lines = paragraphs.map((p, id) => ({ id, text: text(p) }));
  return {
    lines,
    async render(edits) {
      const seen = new Set();
      for (const { id, replacement, after } of edits) {
        const p = paragraphs[id];
        if (!p || seen.has(id)) throw Error("Invalid paragraph edit");
        seen.add(id);
        const parent = p.parentNode;
        const anchor = p.nextSibling;
        for (const addition of after) {
          if (addition.trim())
            parent.insertBefore(sibling(p, addition.trim()), anchor);
        }
        if (replacement === null) continue;
        if (replacement === "") {
          if (parent.localName === "tc" || children(p, "sectPr").length)
            rewrite(p, "");
          else parent.removeChild(p);
        } else rewrite(p, replacement);
      }
      zip.file("word/document.xml", new XMLSerializer().serializeToString(doc));
      return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
    },
  };
}
