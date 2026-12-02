// PDF export of an invoice: readable A4 document (PDF/A-3b) and, for CII invoices, ZUGFeRD
// (profile XRECHNUNG) with the original XML embedded. Loaded on demand by the viewer.
import { t, kids, one, val, setCurrency } from "../format.ts";
import { Layout, PAGE, type Input } from "./layout.ts";
import { PdfWriter, bytes, utf8, textString, pdfString, pdfName, dates, hash128, fromBase64, srgbProfile, type Bytes } from "./writer.ts";
import { regular, bold } from "./fonts/sans.ts";
import { xmp, ZUGFERD_FILE } from "./zugferd.ts";

export type PdfMode = "visual" | "zugferd";
export interface PdfResult { pdf: Bytes; missing: string[]; fileName: string }

const PRODUCER = "XRechnung Viewer";

interface Embedded { name: string; mime: string; data: Bytes; desc: string; relation: "Alternative" | "Supplement" }

/**
 * @param xml the original file, embedded byte for byte in ZUGFeRD mode
 * @param now creation date (fixed in tests for reproducible output)
 */
export async function createPdf(model: Input, mode: PdfMode, xml: Bytes, now = new Date()): Promise<PdfResult> {
  if (mode === "zugferd" && model.syntax !== "CII") throw new Error(t.pdfZugferdUbl);
  const { inv } = model;
  setCurrency(val(inv, "Invoice_currency_code") || "EUR");
  const zugferd = mode === "zugferd";

  // files to embed
  const files: Embedded[] = [];
  const embedded = new Map<number, string>(); // attachment index -> file name in the PDF
  if (zugferd) {
    files.push({ name: ZUGFERD_FILE, mime: "text/xml", data: xml, desc: "ZUGFeRD / XRechnung", relation: "Alternative" });
    const used = new Set([ZUGFERD_FILE]);
    for (const [index, d] of kids(inv, "ADDITIONAL_SUPPORTING_DOCUMENTS").entries()) {
      const file = one(d, "Attached_document");
      if (!file) continue;
      let data: Bytes;
      try { data = fromBase64(file.textContent ?? ""); } catch { continue; } // damaged attachment: listed, not embedded
      if (!data.length) continue;
      let name = (file.getAttribute("filename") || val(d, "Supporting_document_reference") || t.attachmentName).replace(/[\\/:*?"<>|]/g, "_");
      const base = name;
      for (let i = 2; used.has(name.toLowerCase()); i++) name = base.replace(/(\.[^.]*)?$/, ` (${i})$1`);
      used.add(name.toLowerCase());
      embedded.set(index, name);
      files.push({ name, mime: file.getAttribute("mime_code") || "application/octet-stream", data,
        desc: val(d, "Supporting_document_description") || name, relation: "Supplement" });
    }
  }

  // pages
  const layout = new Layout();
  const pages = layout.invoice(model, { xmlName: zugferd ? ZUGFERD_FILE : undefined, embedded });

  const w = new PdfWriter();
  const d = dates(now);
  const number = val(inv, "Invoice_number");
  const title = `${t.types[val(inv, "Invoice_type_code")] || t.title} ${number}`.trim();

  const f1 = w.font(regular, "EREGUL"), f2 = w.font(bold, "EBOLDX");
  const pagesRef = w.alloc();
  const kidsRefs = pages.map(ops => {
    const content = w.stream("", bytes(ops));
    return w.add(`<< /Type /Page /Parent ${pagesRef} 0 R /MediaBox [0 0 ${PAGE.w} ${PAGE.h}] ` +
      `/Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${content} 0 R >>`);
  });
  w.set(pagesRef, `<< /Type /Pages /Kids [${kidsRefs.map(k => `${k} 0 R`).join(" ")}] /Count ${kidsRefs.length} >>`);

  const metadata = w.stream("/Type /Metadata /Subtype /XML", utf8(xmp({ title, producer: PRODUCER, created: d.xmp, zugferd })), false);
  const icc = w.stream("/N 3", srgbProfile());
  const intent = w.add(`<< /Type /OutputIntent /S /GTS_PDFA1 /OutputConditionIdentifier (sRGB IEC61966-2.1) /Info (sRGB) /DestOutputProfile ${icc} 0 R >>`);

  const specs = files.map(f => {
    const ef = w.stream(`/Type /EmbeddedFile /Subtype ${pdfName(f.mime)} /Params << /Size ${f.data.length} /ModDate ${pdfString(d.pdf)} >>`, f.data);
    return { name: f.name, ref: w.add(`<< /Type /Filespec /F ${textString(f.name)} /UF ${textString(f.name)} /Desc ${textString(f.desc)}` +
      ` /AFRelationship /${f.relation} /EF << /F ${ef} 0 R /UF ${ef} 0 R >> >>`) };
  });
  // name trees are sorted by key (byte order of the UTF-16 strings)
  const sorted = [...specs].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  const names = specs.length ? ` /Names << /EmbeddedFiles << /Names [${sorted.map(s => `${textString(s.name)} ${s.ref} 0 R`).join(" ")}] >> >>` +
    ` /AF [${specs.map(s => `${s.ref} 0 R`).join(" ")}] /PageMode /UseAttachments` : "";

  const root = w.add(`<< /Type /Catalog /Pages ${pagesRef} 0 R /Metadata ${metadata} 0 R /OutputIntents [${intent} 0 R]` +
    ` /Lang ${pdfString(t.locale)} /ViewerPreferences << /DisplayDocTitle true >>${names} >>`);
  const info = w.add(`<< /Title ${textString(title)} /Creator ${textString(PRODUCER)} /Producer ${textString(PRODUCER)}` +
    ` /CreationDate ${pdfString(d.pdf)} /ModDate ${pdfString(d.pdf)} >>`);

  const seed = bytes(mode + d.pdf), idData = new Uint8Array(seed.length + xml.length);
  idData.set(seed); idData.set(xml, seed.length);
  const pdf = await w.finish(root, info, hash128(idData));
  const safe = (number || "rechnung").replace(/[\\/:*?"<>|\s]+/g, "_");
  return { pdf, missing: [...layout.missing], fileName: `${safe}${zugferd ? "-zugferd" : ""}.pdf` };
}
