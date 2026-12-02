// Creates the PDF export (visual, and ZUGFeRD for CII) for every test invoice in spec/ and checks it.
// Usage: npm run test:pdf   (optional: --out <dir> to keep the PDFs; files or folders as further arguments)
// Checks: cross-reference table points at the objects, output is reproducible, the embedded XML equals the input
// byte for byte, and (if pdftotext from poppler is installed) number, amount due and line names are in the text.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { DOMParser } from "@xmldom/xmldom";
import { toXr } from "../src/xr/index.ts";
import { createPdf, type PdfMode } from "../src/pdf/index.ts";
import { money, setCurrency, kids, one, val } from "../src/format.ts";

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const outAt = args.indexOf("--out");
const out = outAt >= 0 ? args.splice(outAt, 2)[1] : fs.mkdtempSync(path.join(os.tmpdir(), "erechnung-pdf-"));
fs.mkdirSync(out, { recursive: true });
const files = (args.length ? args : [path.join(root, "spec")]).flatMap(function collect(p: string): string[] {
  if (fs.statSync(p).isDirectory()) return fs.readdirSync(p).flatMap(n => collect(path.join(p, n)));
  return p.endsWith(".xml") ? [p] : [];
});

const hasPdftotext = (() => { try { execFileSync("pdftotext", ["-v"], { stdio: "ignore" }); return true; } catch { return false; } })();
const NOW = new Date("2026-01-01T12:00:00Z");
const latin1 = (b: Uint8Array) => Buffer.from(b).toString("latin1");

/** Checks the xref table and returns the objects as latin1 strings keyed by number. */
function objects(pdf: Uint8Array): Map<number, string> {
  const s = latin1(pdf);
  const start = Number(s.match(/startxref\s+(\d+)\s+%%EOF\s*$/)?.[1]);
  if (!(start > 0) || !s.startsWith("xref", start)) throw new Error("startxref does not point at the xref table");
  const head = s.slice(start).match(/^xref\n0 (\d+)\n/);
  if (!head) throw new Error("xref header missing");
  const count = Number(head[1]);
  const table = s.slice(start + head[0].length).split("\n").slice(0, count);
  const objs = new Map<number, string>();
  for (let n = 1; n < count; n++) {
    const offset = Number(table[n].slice(0, 10));
    if (!s.startsWith(`${n} 0 obj\n`, offset)) throw new Error(`xref entry ${n} does not point at object ${n}`);
    objs.set(n, s.slice(offset, s.indexOf("\nendobj\n", offset)));
  }
  return objs;
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Embedded XML stream (the only text/xml EmbeddedFile), decompressed. */
async function embeddedXml(objs: Map<number, string>): Promise<Uint8Array | null> {
  for (const o of objs.values()) {
    if (!o.includes("/Type /EmbeddedFile /Subtype /text#2Fxml")) continue;
    const len = Number(o.match(/\/Length (\d+)/)![1]);
    const at = o.indexOf(">>\nstream\n") + ">>\nstream\n".length;
    const raw = Buffer.from(o.slice(at, at + len), "latin1");
    return o.includes("/FlateDecode") ? inflate(raw) : raw;
  }
  return null;
}

const squash = (s: string) => s.replace(/\s+/g, "");
let ok = 0, skipped = 0;
const failures: string[] = [];
const time = { pdf: 0 };
for (const f of files.sort()) {
  const raw = new Uint8Array(fs.readFileSync(f));
  let doc: Document;
  try {
    doc = new DOMParser({ onError: (level: string, msg: string) => { if (level === "fatalError") throw new Error(msg); } })
      .parseFromString(Buffer.from(raw).toString("utf8").replace(/^﻿/, ""), "application/xml") as unknown as Document;
  } catch { skipped++; continue; }
  const r = toXr(doc);
  if (!r) { skipped++; continue; }
  const model = { inv: r.model.documentElement as unknown as Element, syntax: r.syntax, src: doc };
  const modes: PdfMode[] = r.syntax === "CII" ? ["visual", "zugferd"] : ["visual"];
  for (const mode of modes) {
    const name = `${path.relative(root, f)} (${mode})`;
    try {
      const t0 = performance.now();
      const res = await createPdf(model, mode, raw, NOW);
      time.pdf += performance.now() - t0;
      const again = await createPdf(model, mode, raw, NOW);
      if (Buffer.compare(Buffer.from(res.pdf), Buffer.from(again.pdf)) !== 0) throw new Error("output is not reproducible");
      const objs = objects(res.pdf);
      if (mode === "zugferd") {
        const xml = await embeddedXml(objs);
        if (!xml || Buffer.compare(Buffer.from(xml), Buffer.from(raw)) !== 0) throw new Error("embedded XML differs from the input");
      }
      const file = path.join(out, path.basename(f, ".xml") + (mode === "zugferd" ? "-zugferd" : "") + ".pdf");
      fs.writeFileSync(file, res.pdf);
      if (hasPdftotext) {
        const text = squash(execFileSync("pdftotext", ["-enc", "UTF-8", file, "-"]).toString("utf8"));
        const inv = model.inv;
        setCurrency(val(inv, "Invoice_currency_code") || "EUR");
        const expect = [val(inv, "Invoice_number"), money(val(one(inv, "DOCUMENT_TOTALS"), "Amount_due_for_payment")),
          ...kids(inv, "INVOICE_LINE").slice(0, 50).map(l => val(l, "ITEM_INFORMATION/Item_name"))]
          .filter(Boolean).map(squash).filter(s => !/[^\x20-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/.test(s)); // only what the font can show
        const missingText = expect.find(e => !text.includes(e.replace(/[  ]/g, "")));
        if (missingText) throw new Error(`text not found in the PDF: ${missingText}`);
      }
      ok++;
    } catch (e) {
      failures.push(`${name}: ${e instanceof Error ? e.message : e}`);
    }
  }
}

console.log(`${ok} PDFs fine, ${failures.length} failed, ${skipped} files not an invoice${hasPdftotext ? "" : " (pdftotext not installed: text not checked)"}`);
console.log(`Time: ${Math.round(time.pdf)} ms, PDFs in ${out}`);
for (const f of failures.slice(0, 20)) console.log("FAILED", f);
process.exit(failures.length ? 1 : 0);
