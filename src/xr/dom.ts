// Helpers for reading UBL/CII and building the XRechnung data model (namespace xr:, as used by KoSIT).
// Only basic DOM functions, so it behaves the same in the browser and in Node tests (with @xmldom/xmldom).

export const XR = "urn:ce.eu:en16931:2017:xoev-de:kosit:standard:xrechnung-1";

const NS: Record<string, string> = {
  cbc: "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2",
  cac: "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2",
  rsm: "urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100",
  ram: "urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100",
  udt: "urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100",
  qdt: "urn:un:unece:uncefact:data:standard:QualifiedDataType:100",
};

export type Src = Element | Attr;

// Paths are split once into [namespace, local name]; this saves noticeable time on large invoices.
type Step = [ns: string, local: string];
const steps = new Map<string, Step[]>();
const parse = (path: string): Step[] => {
  let s = steps.get(path);
  if (!s) steps.set(path, s = path.split("/").map(p => { const i = p.indexOf(":"); return [NS[p.slice(0, i)], p.slice(i + 1)]; }));
  return s;
};
const matches = (e: Element, step: string): boolean => {
  const [ns, local] = parse(step)[0];
  return e.localName === local && e.namespaceURI === ns;
};

/** Child path like "cac:Party/cbc:Name" from one or more elements, in document order. */
export function q(ctx: Element | Element[] | null | undefined, path: string): Element[] {
  let cur = ctx == null ? [] : Array.isArray(ctx) ? ctx : [ctx];
  for (const [ns, local] of parse(path)) {
    const next: Element[] = [];
    for (const e of cur) for (let n = e.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 1 && (n as Element).localName === local && (n as Element).namespaceURI === ns) next.push(n as Element);
    }
    cur = next;
  }
  return cur;
}

/** Attribute as a list (empty if absent), so it can be used like a path result. */
export const attr = (els: Element[], name: string): Attr[] =>
  els.flatMap(e => { const a = e.getAttributeNode(name); return a ? [a] : []; });

/** String value like XPath string(): text of an element or value of an attribute. */
export const str = (n: Src): string => n.nodeType === 2 ? (n as Attr).value : n.textContent ?? "";

/** Following sibling elements with this name (XPath following-sibling::step). */
export function followingSiblings(e: Element, step: string): Element[] {
  const out: Element[] = [];
  for (let n = e.nextSibling; n; n = n.nextSibling) if (n.nodeType === 1 && matches(n as Element, step)) out.push(n as Element);
  return out;
}

/** Is there a sibling element before (before=true) or after with this name and a matching value? */
export function sibling(e: Element, step: string, test: (v: string) => boolean, before: boolean): boolean {
  for (let n = before ? e.previousSibling : e.nextSibling; n; n = before ? n.previousSibling : n.nextSibling) {
    if (n.nodeType === 1 && matches(n as Element, step) && test(str(n as Element))) return true;
  }
  return false;
}
export const followingIs = (e: Element, step: string, v: string) => sibling(e, step, s => s === v, false);
export const precedingIs = (e: Element, step: string, v: string) => sibling(e, step, s => s === v, true);

const isLeapYear = (y: number) => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
const pad = (n: number, w: number) => String(n).padStart(w, "0");

/** Date like the KoSIT template "date": hyphens removed, first 8 digits as YYYYMMDD, otherwise a notice text. */
export function xrDate(value: string): string {
  const n = value.replace(/-/g, "").replace(/\s+/g, " ").trim();
  const part = (from: number, len: number, max: number) => {
    const s = n.slice(from, from + len);
    const v = new RegExp(`^[0-9]{${len}}`).test(s) ? Number(s) : 0;
    return v > 0 && v <= max ? v : 0;
  };
  const y = part(0, 4, 9999), m = part(4, 2, 12), d = part(6, 2, 31);
  const days = [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  // Invalid calendar days (e.g. 30 February) make the KoSIT conversion fail; here they get the notice text.
  return y && m && d && d <= days[m - 1] ? `${pad(y, 4)}-${pad(m, 2)}-${pad(d, 2)}` : `ILLEGAL DATE FORMAT of "${value}".`;
}

export type Kind = "text" | "date" | "id" | "bin";

/** Builds the model document; every element gets its field number as xr:id. */
export class Builder {
  readonly doc: Document;
  readonly root: Element;
  constructor(impl: DOMImplementation) {
    this.doc = impl.createDocument(XR, "xr:invoice", null);
    this.root = this.doc.documentElement;
  }

  el(parent: Element, name: string, id: string, text?: string): Element {
    const e = this.doc.createElementNS(XR, "xr:" + name);
    e.setAttributeNS(XR, "xr:id", id);
    if (text !== undefined) e.appendChild(this.doc.createTextNode(text));
    parent.appendChild(e);
    return e;
  }

  /** One element per source node (BT). "id" copies scheme attributes, "bin" MIME type and file name. */
  bt(parent: Element, nodes: Src[], name: string, id: string, kind: Kind = "text"): void {
    for (const n of nodes) {
      const e = this.el(parent, name, id, kind === "date" ? xrDate(str(n)) : str(n));
      if (n.nodeType !== 1) continue;
      const s = n as Element;
      if (kind === "id") {
        const scheme = s.getAttributeNode("listID") ?? s.getAttributeNode("schemeID");
        if (scheme) e.setAttribute("scheme_identifier", scheme.value);
        const version = s.getAttributeNode("listVersionID") ?? s.getAttributeNode("schemeVersionID");
        if (version) e.setAttribute("scheme_version_identifier", version.value);
      } else if (kind === "bin") {
        if (s.hasAttribute("mimeCode")) e.setAttribute("mime_code", s.getAttribute("mimeCode")!);
        if (s.hasAttribute("filename")) e.setAttribute("filename", s.getAttribute("filename")!);
      }
    }
  }

  /** Group (BG) that only appears if it contains at least one field. */
  bg(parent: Element, name: string, id: string, fill: (g: Element) => void): void {
    const g = this.doc.createElementNS(XR, "xr:" + name);
    g.setAttributeNS(XR, "xr:id", id);
    fill(g);
    if (g.firstChild) parent.appendChild(g);
  }
}
