// Compares the own parsers (src/xr) with the official KoSIT stylesheets over all test invoices in spec/.
// Usage: npm test   (optional: files or folders as arguments)
// Compares the XRechnung model in order: element path, attributes (except xr:src) and text.
import fs from "node:fs";
import path from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { compileStylesheet } from "@tradik/xslt3";
import { toXr } from "../src/xr/index.ts";

const root = path.resolve(import.meta.dirname, "..");
const spec = path.join(root, "spec");
const visu = fs.readdirSync(spec).filter(d => /-visualization-/.test(d)).sort().at(-1)!;
const xslDir = path.join(spec, visu, "xsl");

const parse = (text: string) => new DOMParser({ onError: (level: string, msg: string) => { if (level === "fatalError") throw new Error(msg); } })
  .parseFromString(text, "application/xml") as unknown as Document;
const read = (f: string) => fs.readFileSync(f, "utf8").replace(/^﻿/, "");
const load = (uri: string) => read(new URL(uri).pathname);
const sheets: Record<string, ReturnType<typeof compileStylesheet>> = {};
const kosit = (file: string, doc: Document): Node => {
  const uri = "file://" + path.join(xslDir, file);
  sheets[file] ??= compileStylesheet(load(uri), { baseUri: uri, parseXml: parse, loadStylesheet: load });
  return sheets[file].transform({ source: doc, dynamicEvaluation: false }).principal as Node;
};

function lines(model: Node): string[] {
  const out: string[] = [];
  const walk = (e: Element, p: string) => {
    for (let c = e.firstChild; c; c = c.nextSibling) {
      if (c.nodeType !== 1) continue;
      const el = c as Element, q = `${p}/${el.localName}`;
      const attrs = Array.from(el.attributes).filter(a => a.localName !== "src" && !a.name.startsWith("xmlns")).map(a => `${a.localName}=${a.value}`).sort().join(" ");
      const leaf = !Array.from(el.childNodes).some(n => n.nodeType === 1);
      out.push(`${q} [${attrs}]${leaf ? " = " + JSON.stringify(el.textContent) : ""}`);
      walk(el, q);
    }
  };
  // compare from the xr:invoice element on (the engine returns a document or a fragment depending on the case)
  const findInvoice = (n: Node): Element | undefined => n.nodeType === 1 && (n as Element).localName === "invoice" ? n as Element
    : Array.from(n.childNodes ?? []).map(findInvoice).find(Boolean);
  walk(findInvoice(model)!, "");
  return out;
}

const args = process.argv.slice(2);
const files = (args.length ? args : [spec]).flatMap(function collect(p: string): string[] {
  if (fs.statSync(p).isDirectory()) return fs.readdirSync(p).flatMap(n => collect(path.join(p, n)));
  return p.endsWith(".xml") ? [p] : [];
});

const FILE = { Invoice: "ubl-invoice-xr.xsl", CreditNote: "ubl-creditnote-xr.xsl", CrossIndustryInvoice: "cii-xr.xsl" } as Record<string, string>;
let same = 0, skipped = 0, kositFailed = 0;
const diffs: string[] = [];
const t = { own: 0, kosit: 0 };
for (const f of files.sort()) {
  let doc: Document;
  try { doc = parse(read(f)); } catch { skipped++; continue; }
  const r0 = performance.now(), own = toXr(doc);
  t.own += performance.now() - r0;
  if (!own) { skipped++; continue; }
  let ref: Node;
  const r1 = performance.now();
  try { ref = kosit(FILE[doc.documentElement!.localName], doc); } catch { kositFailed++; continue; } // KoSIT fails e.g. on 30 February
  t.kosit += performance.now() - r1;
  const a = lines(ref), b = lines(own.model);
  const i = a.findIndex((l, k) => l !== b[k]);
  if (i === -1 && a.length === b.length) { same++; continue; }
  const at = i === -1 ? Math.min(a.length, b.length) : i;
  diffs.push(`${path.relative(root, f)}\n    KoSIT: ${a[at] ?? "(end)"}\n    own:   ${b[at] ?? "(end)"}`);
}

console.log(`${same} identical, ${diffs.length} different, ${kositFailed} not convertible by KoSIT, ${skipped} not an invoice`);
console.log(`Time: own parsers ${Math.round(t.own)} ms, KoSIT ${Math.round(t.kosit)} ms`);
for (const d of diffs.slice(0, 15)) console.log("DIFFERENCE", d);
process.exit(diffs.length ? 1 : 0);
