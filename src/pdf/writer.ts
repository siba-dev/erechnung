// Minimal PDF writer: objects, compressed streams, cross-reference table, embedded TrueType fonts
// (WinAnsiEncoding), embedded files and XMP metadata. Produces PDF 1.7 suitable for PDF/A-3b.
// No dependencies: compression uses the built-in CompressionStream ("deflate" = zlib, i.e. FlateDecode).

export type Bytes = Uint8Array<ArrayBuffer>;

// ---------- Text encoding ----------
/** Unicode -> WinAnsi code for 0x80..0x9F; 0xA0..0xFF equal Latin-1. */
const CP1252: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88,
  0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93,
  0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b,
  0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};
/** Characters without a WinAnsi glyph that have an obvious substitute. */
const SUBST: Record<string, string> = {
  "−": "-", "‐": "-", "‑": "-", "‒": "-", "―": "\x97" /* WinAnsi em dash */, " ": " ", " ": " ",
  " ": " ", " ": " ", " ": " ", " ": " ", "′": "'", "″": "\"", "✓": "", "​": "",
  "­": "", "﻿": "",
};

/**
 * Converts text to a WinAnsi byte string (one char per byte, code 0..255). Characters without a glyph become "?"
 * and are reported in `missing`.
 */
export function winAnsi(text: string, missing?: Set<string>): string {
  let out = "";
  for (const ch of text.normalize("NFC")) {
    const c = ch.codePointAt(0)!;
    if (c === 9) { out += " "; continue; }
    if (c < 32 || c === 127) continue;
    if (c < 127 || (c >= 0xa0 && c <= 0xff)) { out += ch; continue; }
    const w = CP1252[c];
    if (w) { out += String.fromCharCode(w); continue; }
    const s = SUBST[ch];
    if (s !== undefined) { out += s; continue; }
    missing?.add(ch);
    out += "?";
  }
  return out;
}

/** Byte string (chars 0..255) -> bytes. */
export const bytes = (s: string): Bytes => {
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
};
export const utf8 = (s: string): Bytes => new TextEncoder().encode(s) as Bytes;

/** PDF literal string from a byte string. */
export const pdfString = (s: string) => "(" + s.replace(/[\\()]/g, "\\$&").replace(/\r/g, "\\r").replace(/\n/g, "\\n") + ")";
/** PDF text string (outside content streams): UTF-16BE with byte order mark, as hex. */
export const textString = (s: string) => {
  let hex = "<FEFF";
  for (let i = 0; i < s.length; i++) hex += s.charCodeAt(i).toString(16).padStart(4, "0").toUpperCase();
  return hex + ">";
};
/** PDF name, e.g. MIME types: "/text#2Fxml". */
export const pdfName = (s: string) => "/" + s.replace(/[^!-~]|[#/()<>[\]{}%]/g, c => "#" + c.charCodeAt(0).toString(16).padStart(2, "0").toUpperCase());

/** Date as PDF date string and as XMP date, both UTC. */
export function dates(d: Date) {
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  const [y, mo, da, h, mi, s] = [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()];
  return {
    pdf: `D:${p(y, 4)}${p(mo)}${p(da)}${p(h)}${p(mi)}${p(s)}+00'00'`,
    xmp: `${p(y, 4)}-${p(mo)}-${p(da)}T${p(h)}:${p(mi)}:${p(s)}+00:00`,
  };
}

/** 128-bit non-cryptographic hash as hex (document ID); deterministic and available everywhere, also on file://. */
export function hash128(data: Bytes): string {
  let h1 = 0x811c9dc5, h2 = 0x01000193, h3 = 0x9e3779b9, h4 = 0x85ebca6b;
  for (let i = 0; i < data.length; i++) {
    const k = data[i];
    h1 = Math.imul(h1 ^ k, 0x01000193); h2 = Math.imul(h2 ^ k, 0x5bd1e995);
    h3 = Math.imul(h3 ^ k, 0x27d4eb2d); h4 = Math.imul(h4 ^ k, 0x165667b1);
    h1 ^= h4 >>> 13; h2 ^= h1 >>> 11; h3 ^= h2 >>> 15; h4 ^= h3 >>> 7;
  }
  return [h1, h2, h3, h4].map(h => (h >>> 0).toString(16).padStart(8, "0")).join("").toUpperCase();
}

// ---------- Compression ----------
export async function deflate(data: Bytes): Promise<Bytes | null> {
  if (typeof CompressionStream === "undefined") return null; // very old browsers: store uncompressed
  const stream = new Blob([data]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Decodes base64 (embedded font data, attachments). */
export function fromBase64(b64: string): Bytes {
  const bin = atob(b64.replace(/\s/g, ""));
  return bytes(bin);
}

// ---------- Document ----------
type Body = string | { dict: string; data: Bytes; compress: boolean };

export class PdfWriter {
  private objects: (Body | undefined)[] = [];

  /** Reserves an object number (for forward references). */
  alloc(): number { this.objects.push(undefined); return this.objects.length; }
  set(n: number, body: string) { this.objects[n - 1] = body; }
  add(body: string): number { const n = this.alloc(); this.set(n, body); return n; }
  /** Stream object; `dict` holds extra entries without << >>, /Length and /Filter are added. */
  stream(dict: string, data: Bytes, compress = true, n = this.alloc()): number {
    this.objects[n - 1] = { dict, data, compress };
    return n;
  }

  /** Embeds a TrueType font as a simple font with WinAnsiEncoding; returns the font object number. */
  font(f: FontMetrics, tag: string): number {
    const file = this.stream(`/Length1 ${fromBase64(f.data).length}`, fromBase64(f.data));
    const name = `${tag}+${f.name}`;
    const desc = this.add(`<< /Type /FontDescriptor /FontName /${name} /Flags 32 /FontBBox [${f.bbox.join(" ")}] /ItalicAngle ${f.italicAngle}` +
      ` /Ascent ${f.ascent} /Descent ${f.descent} /CapHeight ${f.capHeight} /StemV ${f.stemV} /FontFile2 ${file} 0 R >>`);
    return this.add(`<< /Type /Font /Subtype /TrueType /BaseFont /${name} /FirstChar 32 /LastChar 255` +
      ` /Widths [${f.widths.join(" ")}] /Encoding /WinAnsiEncoding /FontDescriptor ${desc} 0 R >>`);
  }

  async finish(root: number, info: number, id: string): Promise<Bytes> {
    const chunks: Bytes[] = [];
    let size = 0;
    const push = (b: Bytes) => { chunks.push(b); size += b.length; };
    push(bytes("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n"));
    const offsets: number[] = [];
    for (let i = 0; i < this.objects.length; i++) {
      const body = this.objects[i];
      if (body === undefined) throw new Error(`PDF object ${i + 1} was reserved but never written`);
      offsets.push(size);
      if (typeof body === "string") { push(bytes(`${i + 1} 0 obj\n${body}\nendobj\n`)); continue; }
      const packed = body.compress ? await deflate(body.data) : null;
      const data = packed ?? body.data;
      push(bytes(`${i + 1} 0 obj\n<< ${body.dict ? body.dict + " " : ""}${packed ? "/Filter /FlateDecode " : ""}/Length ${data.length} >>\nstream\n`));
      push(data);
      push(bytes("\nendstream\nendobj\n"));
    }
    const xref = size;
    let table = `xref\n0 ${this.objects.length + 1}\n0000000000 65535 f \n`;
    for (const o of offsets) table += `${String(o).padStart(10, "0")} 00000 n \n`;
    push(bytes(table + `trailer\n<< /Size ${this.objects.length + 1} /Root ${root} 0 R /Info ${info} 0 R /ID [<${id}> <${id}>] >>\nstartxref\n${xref}\n%%EOF\n`));
    const out = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) { out.set(c, at); at += c.length; }
    return out;
  }
}

export interface FontMetrics {
  name: string; ascent: number; descent: number; capHeight: number; bbox: number[];
  italicAngle: number; stemV: number; widths: number[]; data: string;
}

// ---------- Colour profile ----------
/**
 * A small ICC v2 display profile for sRGB (D50-adapted primaries, gamma 2.2), required as PDF/A output intent.
 * Generated here instead of shipping a profile file.
 */
export function srgbProfile(): Bytes {
  const tags: [string, Bytes][] = [];
  const be = (n: number, len: number) => { const b = new Uint8Array(len); for (let i = len - 1; i >= 0; i--) { b[i] = n & 0xff; n = Math.floor(n / 256); } return b; };
  const cat = (...parts: Uint8Array[]) => { const o = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let a = 0; for (const p of parts) { o.set(p, a); a += p.length; } return o; };
  const ascii = (s: string) => bytes(s);
  const s15 = (v: number) => be(Math.round(v * 65536) >>> 0, 4);
  const xyz = (x: number, y: number, z: number) => cat(ascii("XYZ "), be(0, 4), s15(x), s15(y), s15(z));
  const text = "sRGB IEC61966-2.1 (approximation)";
  const desc = cat(ascii("desc"), be(0, 4), be(text.length + 1, 4), ascii(text), new Uint8Array(1), be(0, 4), be(0, 4), be(0, 2), be(0, 1), new Uint8Array(67));
  const curve = cat(ascii("curv"), be(0, 4), be(1, 4), be(563, 2), new Uint8Array(2)); // gamma 2.2 as u8Fixed8
  tags.push(["desc", desc], ["cprt", cat(ascii("text"), be(0, 4), ascii("No copyright, use freely"), new Uint8Array(1))],
    ["wtpt", xyz(0.9642, 1, 0.8249)], ["rXYZ", xyz(0.4361, 0.2225, 0.0139)], ["gXYZ", xyz(0.3851, 0.7169, 0.0971)],
    ["bXYZ", xyz(0.1431, 0.0606, 0.7141)], ["rTRC", curve], ["gTRC", curve], ["bTRC", curve]);
  const pad4 = (b: Uint8Array) => b.length % 4 ? cat(b, new Uint8Array(4 - b.length % 4)) : b;
  let offset = 128 + 4 + tags.length * 12;
  const table: Uint8Array[] = [be(tags.length, 4)], data: Uint8Array[] = [];
  const seen = new Map<Uint8Array, number>();
  for (const [sig, d] of tags) {
    let at = seen.get(d);
    if (at === undefined) { at = offset; seen.set(d, at); const p = pad4(d); data.push(p); offset += p.length; }
    table.push(ascii(sig), be(at, 4), be(d.length, 4));
  }
  const header = cat(be(offset, 4), be(0, 4), be(0x02100000, 4), ascii("mntr"), ascii("RGB "), ascii("XYZ "),
    be(2026, 2), be(1, 2), be(1, 2), be(0, 2), be(0, 2), be(0, 2), ascii("acsp"), new Uint8Array(24),
    be(0, 4), s15(0.9642), s15(1), s15(0.8249), new Uint8Array(48)); // 128-byte header
  return cat(header, ...table, ...data) as Bytes;
}
