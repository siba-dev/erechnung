// Differential fuzzing: randomly mutated test invoices through the own parsers and the KoSIT stylesheets.
// Usage: npm run test:fuzz [count]   Reports differences and crashes; KoSIT's own failures (e.g. 30 February) are counted separately.
import fs from "node:fs"; import path from "node:path";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import { compileStylesheet } from "@tradik/xslt3";
import { toXr } from "../src/xr/index.ts";
const N = Number(process.argv[2] ?? 3000);
const spec = "spec", visu = fs.readdirSync(spec).filter(d => /-visualization-/.test(d)).sort().at(-1)!, xslDir = path.resolve(spec, visu, "xsl");
const parse = (t: string) => new DOMParser({ onError: () => {} }).parseFromString(t, "application/xml") as unknown as Document;
const load = (u: string) => fs.readFileSync(new URL(u).pathname, "utf8").replace(/^﻿/, "");
const sheets: Record<string, any> = {};
const kosit = (f: string, d: Document) => { const uri = "file://" + path.join(xslDir, f); sheets[f] ??= compileStylesheet(load(uri), { baseUri: uri, parseXml: parse, loadStylesheet: load }); return sheets[f].transform({ source: d, dynamicEvaluation: false }).principal; };
const FILE: Record<string, string> = { Invoice: "ubl-invoice-xr.xsl", CreditNote: "ubl-creditnote-xr.xsl", CrossIndustryInvoice: "cii-xr.xsl" };
function lines(model: any): string[] {
  const out: string[] = [];
  const find = (n: any): any => n.nodeType === 1 && n.localName === "invoice" ? n : Array.from(n.childNodes ?? []).map(find).find(Boolean);
  (function walk(e: any, p: string) { for (let c = e.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) {
    const q = p + "/" + c.localName; const at = Array.from(c.attributes as any[]).filter(a => a.localName !== "src" && !a.name.startsWith("xmlns")).map(a => a.localName + "=" + a.value).sort().join(" ");
    const leaf = !Array.from(c.childNodes as any[]).some(n => n.nodeType === 1); out.push(q + " [" + at + "]" + (leaf ? " = " + JSON.stringify(c.textContent) : "")); walk(c, q); } })(find(model), "");
  return out;
}
let seed = 4242; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648); const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const EDGE = ["", " ", "\t", "VAT", "FC", "VA", "SEPA", "false", "true", "130", "50", "050", "916", "102", "203", "AAA", "ADU", "abc", "58", "30", "EUR", "USD", "2024-02-30", "20240101", "2024-01-01+01:00", "x\ny", "__proto__"];
const files: string[] = [];
(function collect(p: string) { for (const n of fs.readdirSync(p)) { const f = path.join(p, n); if (fs.statSync(f).isDirectory()) collect(f); else if (f.endsWith(".xml") && fs.statSync(f).size < 150000) files.push(f); } })(spec);
const bases = files.map(f => fs.readFileSync(f, "utf8")).filter(x => /<(\w+:)?(Invoice|CreditNote|CrossIndustryInvoice)[\s>]/.test(x.slice(0, 3000)));
function mutate(xml: string): { xml: string; ops: string[] } {
  const d = parse(xml); const all = Array.from(d.getElementsByTagName("*")).slice(1) as any[]; const ops: string[] = [];
  for (let n = 1 + Math.floor(rnd() * 5); n > 0; n--) {
    const el = pick(all); if (!el?.parentNode) continue; const op = Math.floor(rnd() * 7);
    if (op === 0) { el.parentNode.removeChild(el); ops.push("del " + el.localName); }
    else if (op === 1) { el.parentNode.insertBefore(el.cloneNode(true), el); ops.push("dup " + el.localName); }
    else if (op <= 3) { const l = pick(all.filter(e => e.parentNode && !e.getElementsByTagName("*").length)); if (l) { const v = pick(EDGE); while (l.firstChild) l.removeChild(l.firstChild); l.appendChild(d.createTextNode(v)); ops.push(`val ${l.localName}=${JSON.stringify(v)}`); } }
    else if (op === 4) { const e = pick(all.filter(e => e.attributes?.length)); if (e) { const a = e.attributes[Math.floor(rnd() * e.attributes.length)]; const v = pick(EDGE); e.setAttribute(a.name, v); ops.push(`attr ${a.name}=${JSON.stringify(v)}`); } }
    else if (op === 5) { const p = el.parentNode; p.removeChild(el); p.appendChild(el); ops.push("toEnd " + el.localName); }
    else { const p = pick(all.filter(e => e.parentNode && e.getElementsByTagName("*").length)); if (p) { p.appendChild(el.cloneNode(true)); ops.push(`${el.localName} in ${p.localName}`); } }
  }
  return { xml: new XMLSerializer().serializeToString(d as any), ops };
}
const st = { cases: 0, identical: 0, different: 0, kosit_failed: 0, own_failed: 0 }; const found = new Map<string, string>();
for (let i = 0; i < N; i++) {
  const { xml, ops } = mutate(pick(bases)); const d = parse(xml); const k = FILE[d.documentElement?.localName ?? ""]; if (!k) continue;
  st.cases++;
  let a: string[], b: string[];
  try { a = lines(kosit(k, d)); } catch { st.kosit_failed++; continue; }
  try { b = lines(toXr(d)!.model); } catch (e) { st.own_failed++; found.set("ERROR " + (e as Error).message.slice(0, 80), ops.join("; ")); continue; }
  const j = a.findIndex((l, x) => l !== b[x]);
  if (j === -1 && a.length === b.length) { st.identical++; continue; }
  st.different++; const at = j === -1 ? Math.min(a.length, b.length) : j;
  const key = (a[at] ?? "(end)").replace(/ = .*/, "").replace(/\[.*\]/, "") + " ⟷ " + (b[at] ?? "(end)").replace(/ = .*/, "").replace(/\[.*\]/, "");
  if (!found.has(key)) found.set(key, `${ops.join("; ")}\n      KoSIT: ${a[at]}\n      own:   ${b[at]}`);
}
console.log(JSON.stringify(st));
for (const [k, v] of [...found].slice(0, 12)) console.log("•", k, "\n     ", v);
