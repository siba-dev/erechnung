// Typesets the XRechnung model on A4 pages: the same sections and order as the screen view (viewer.ts render()),
// without "All data". Produces one content stream per page (as byte strings) for the writer.
// Coordinates: x from the left, y from the top of the page (converted to PDF coordinates when drawing).
import { t, kids, one, val, money, num, pct, date, range, country, iban, unit, address, type MaybeElement } from "../format.ts";
import { winAnsi, fromBase64 } from "./writer.ts";
import { regular, bold } from "./fonts/sans.ts";

export const PAGE = { w: 595.28, h: 841.89 }; // A4 in points
const M = { l: 50, r: 50, t: 48, b: 64 };
const CW = PAGE.w - M.l - M.r;

type RGB = readonly [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) / 255 * 1000) / 1000) as unknown as RGB;
// same palette as the light screen theme (src/erechnung.html)
const C = {
  ink: hex("#131a19"), muted: hex("#5f6d6a"), faint: hex("#95a29f"), line: hex("#dfe6e4"),
  soft: hex("#f5f8f7"), accent: hex("#0f766e"), accentSoft: hex("#e3f2ef"), warn: hex("#b54708"),
};

type Font = 0 | 1; // 0 = regular (/F1), 1 = bold (/F2)
const WIDTHS = [regular.widths, bold.widths];
const n2 = (v: number) => (Math.round(v * 100) / 100).toString();

/** A line of already encoded (WinAnsi) text with its style. */
interface Ln { s: string; f: Font; size: number; color: RGB; lh: number; dx?: number; top?: number; warn?: boolean }

export interface Input { inv: Element; syntax: string; src: Document }
export interface Options {
  /** File name of the embedded XML (ZUGFeRD mode) */
  xmlName?: string;
  /** Attachments embedded in the PDF: index among ADDITIONAL_SUPPORTING_DOCUMENTS -> file name in the PDF */
  embedded?: Map<number, string>;
}

export class Layout {
  pages: string[] = [];
  private ops = "";
  y = M.t;
  /** Characters without a glyph in the PDF font */
  readonly missing = new Set<string>();
  /** Redrawn after a page break inside the lines table */
  private repeatHeader: (() => void) | null = null;

  constructor() { this.newPage(true); }

  // ---------- Text ----------
  enc(s: string) { return winAnsi(s, this.missing); }
  width(s: string, f: Font, size: number) {
    let w = 0;
    const tab = WIDTHS[f];
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); w += c >= 32 ? tab[c - 32] : 0; }
    return w * size / 1000;
  }
  /** Encodes and wraps text to a width; explicit line breaks are kept, overlong words are broken. */
  wrap(text: string, f: Font, size: number, width: number): string[] {
    const out: string[] = [];
    for (const para of text.replace(/\r\n?/g, "\n").split("\n").map(p => this.enc(p))) { // enc() drops "\n"
      let line = "";
      for (const word of para.split(/(?<= )/)) { // keep the space with the word before it
        if (this.width(line + word, f, size) <= width || !line) {
          line += word;
          while (this.width(line.trimEnd(), f, size) > width && line.length > 1) { // single word wider than the column
            let cut = line.length - 1;
            while (cut > 1 && this.width(line.slice(0, cut), f, size) > width) cut--;
            out.push(line.slice(0, cut));
            line = line.slice(cut);
          }
        } else { out.push(line.trimEnd()); line = word; }
      }
      out.push(line.trimEnd());
    }
    return out;
  }
  lines(text: string, f: Font, size: number, width: number, color: RGB, lh = size * 1.32): Ln[] {
    return text ? this.wrap(text, f, size, width).map(s => ({ s, f, size, color, lh })) : [];
  }
  static height(lns: Ln[]) { return lns.reduce((h, l) => h + l.lh + (l.top ?? 0), 0); }
  /** Adds space above the first line. */
  static above(lns: Ln[], top: number): Ln[] { return lns.map((l, i) => i ? l : { ...l, top }); }

  // ---------- Drawing ----------
  text(s: string, x: number, y: number, f: Font, size: number, color: RGB, align: "l" | "r" = "l", spacing = 0) {
    if (!s) return;
    const px = align === "r" ? x - this.width(s, f, size) - spacing * Math.max(0, s.length - 1) : x;
    const esc = s.replace(/[\\()]/g, "\\$&");
    this.ops += `BT ${color.join(" ")} rg /F${f + 1} ${n2(size)} Tf ${spacing ? n2(spacing) + " Tc " : ""}1 0 0 1 ${n2(px)} ${n2(PAGE.h - y)} Tm (${esc}) Tj${spacing ? " 0 Tc" : ""} ET\n`;
  }
  /** Draws lines from y (top of the first line); returns the y below them. */
  draw(lns: Ln[], x: number, y: number, align: "l" | "r" = "l") {
    for (const l of lns) {
      y += l.top ?? 0;
      if (l.warn) this.warnIcon(x, y + l.size * 0.93, l.size);
      this.text(l.s, x + (l.dx ?? 0), y + l.size * 0.93, l.f, l.size, l.color, align);
      y += l.lh;
    }
    return y;
  }
  /** Warning triangle with "!" sitting on the baseline at x, about as tall as the capitals of `size`. */
  warnIcon(x: number, base: number, size: number) {
    const s = size * 1.05, top = base - s * 0.87, bx = PAGE.h - base, ty = PAGE.h - top;
    this.ops += `${C.warn.join(" ")} rg ${n2(x)} ${n2(bx)} m ${n2(x + s)} ${n2(bx)} l ${n2(x + s / 2)} ${n2(ty)} l h f\n`;
    const w = s * 0.13;
    this.rect(x + s / 2 - w / 2, top + s * 0.3, w, s * 0.3, [1, 1, 1]);
    this.rect(x + s / 2 - w / 2, top + s * 0.67, w, w, [1, 1, 1]);
  }
  rect(x: number, y: number, w: number, h: number, color: RGB) {
    this.ops += `${color.join(" ")} rg ${n2(x)} ${n2(PAGE.h - y - h)} ${n2(w)} ${n2(h)} re f\n`;
  }
  hline(x: number, y: number, w: number, color = C.line, width = 0.6) {
    this.ops += `${color.join(" ")} RG ${n2(width)} w ${n2(x)} ${n2(PAGE.h - y)} m ${n2(x + w)} ${n2(PAGE.h - y)} l S\n`;
  }

  // ---------- Pages ----------
  get bottom() { return PAGE.h - M.b; }
  newPage(first = false) {
    if (!first) this.pages.push(this.ops);
    this.ops = "";
    this.y = M.t;
    this.repeatHeader?.();
  }
  /** Starts a new page unless `h` more points fit on this one. */
  need(h: number) { if (this.y + h > this.bottom && this.y > M.t + 1) this.newPage(); }
  /** Finishes the document: footer with page numbers on every page. */
  finish(footer: string): string[] {
    this.pages.push(this.ops);
    const left = this.enc(footer);
    return this.pages.map((ops, i) => {
      this.ops = "";
      const y = PAGE.h - M.b + 26;
      this.hline(M.l, y - 12, CW);
      this.text(this.trim(left, 0, 7.5, CW - 90), M.l, y, 0, 7.5, C.faint);
      this.text(this.enc(t.page(i + 1, this.pages.length)), M.l + CW, y, 0, 7.5, C.faint, "r");
      return ops + this.ops;
    });
  }
  /** Shortens an encoded single line to a width with an ellipsis. */
  trim(s: string, f: Font, size: number, width: number) {
    if (this.width(s, f, size) <= width) return s;
    while (s && this.width(s + "\x85", f, size) > width) s = s.slice(0, -1);
    return s + "\x85";
  }

  // ---------- Building blocks ----------
  section(title: string | null, minBody = 30) {
    this.need((title ? 36 : 18) + minBody);
    this.y += 10;
    this.hline(M.l, this.y, CW);
    this.y += 16;
    if (title) {
      this.text(this.enc(title.toLocaleUpperCase(t.locale)), M.l, this.y + 7, 1, 7.5, C.muted, "l", 0.6);
      this.y += 18;
    }
  }
  /**
   * Columns of lines side by side; page break before the row if it does not fit, split over pages if it is taller
   * than a page. With `pad`, each column is drawn as a card on a soft background.
   */
  columns(cols: Ln[][], widths: number[], gap: number, pad = 0) {
    const h = Math.max(0, ...cols.map(Layout.height));
    if (!h) return;
    // fits on a page: keep together; taller: start right here if a few lines fit, like note()
    this.need(h + 2 * pad <= this.bottom - M.t ? h + 2 * pad : 2 * pad + 40);
    const lh = (l: Ln) => l.lh + (l.top ?? 0);
    for (let rest = cols; ;) {
      const room = this.bottom - this.y - 2 * pad;
      const fit = rest.map(c => { let k = 0, ch = 0; while (k < c.length && ch + lh(c[k]) <= room) ch += lh(c[k++]); return k; });
      const sh = Math.max(...rest.map((c, i) => Layout.height(c.slice(0, fit[i]))));
      let x = M.l;
      rest.forEach((c, i) => {
        if (pad && c.length) this.rect(x, this.y, widths[i], sh + 2 * pad, C.soft);
        this.draw(c.slice(0, fit[i]), x + pad, this.y + pad);
        x += widths[i] + gap;
      });
      rest = rest.map((c, i) => c.slice(fit[i]));
      if (rest.every(c => !c.length)) { this.y += sh + 2 * pad; return; }
      this.newPage();
    }
  }
  /** Label/value grid (like the "facts" list on screen). */
  facts(pairs: [string, string][], cols = 3) {
    const items = pairs.filter(([, v]) => v);
    const gap = 16, w = (CW - gap * (cols - 1)) / cols;
    for (let i = 0; i < items.length; i += cols) {
      this.columns(items.slice(i, i + cols).map(([k, v]) => Layout.above([
        ...this.lines(k, 0, 7.5, w, C.muted, 10.5), ...this.lines(v, 0, 9, w, C.ink, 12)], i ? 8 : 0)), Array(cols).fill(w), gap);
    }
  }
  /** Text on a soft background with an accent bar on the left; may run over several pages. */
  note(chip: string, text: string) {
    const pad = 7, x = M.l, w = CW;
    const chipLns = chip ? this.lines(chip, 1, 7.5, w - 2 * pad - 3, C.muted, 11) : [];
    const lns = [...chipLns, ...this.lines(text, 0, 8.5, w - 2 * pad - 3, C.ink, 11.5)];
    this.need(pad * 2 + Math.min(Layout.height(lns), 40));
    let first = true;
    for (let i = 0; i < lns.length; i++) {
      const l = lns[i], last = i === lns.length - 1;
      const top = first ? pad : 0, h = top + l.lh + (last ? pad : 0);
      if (this.y + h > this.bottom) { this.newPage(); first = true; i--; continue; }
      this.rect(x, this.y, w, h, C.soft);
      this.rect(x, this.y, 2.2, h, C.accent);
      this.draw([l], x + pad + 3, this.y + top);
      this.y += h;
      first = false;
    }
    this.y += 6;
  }

  // ---------- Invoice ----------
  invoice({ inv, syntax, src }: Input, opts: Options) {
    const s = one(inv, "SELLER"), b = one(inv, "BUYER"), del = one(inv, "DELIVERY_INFORMATION");
    const tot = one(inv, "DOCUMENT_TOTALS");
    const type = val(inv, "Invoice_type_code");
    const spec = val(inv, "PROCESS_CONTROL/Specification_identifier");
    const xrv = spec.match(/xrechnung_(\d+\.\d+)/), enYear = spec.match(/en16931:(\d{4})/);
    const lines = kids(inv, "INVOICE_LINE");
    const buyerRefs = val(inv, "Buyer_reference") ? [val(inv, "Buyer_reference")]
      : [...src.getElementsByTagNameNS("*", "BuyerAssignedReference")].map(e => val(e, "BuyerReference")).filter(Boolean);
    const period = one(inv, "INVOICING_PERIOD");

    // Head: type, number, chips; amount due on the right
    const rightW = 190, leftW = CW - rightW - 20;
    const chips = [xrv ? `XRechnung ${xrv[1]}` : "EN 16931" + (enYear ? ":" + enYear[1] : ""), /extension/i.test(spec) ? "Extension" : "",
      syntax, val(inv, "Invoice_currency_code") || "EUR", t.positions(lines.length)].filter(Boolean).join("  ·  ");
    const left = [...this.lines(t.types[type] || t.invoiceOfType(type), 1, 9.5, leftW, C.accent, 14),
      ...this.lines(t.no(val(inv, "Invoice_number")), 1, 20, leftW, C.ink, 25), ...this.lines(chips, 0, 8, leftW, C.muted, 11)];
    const due = val(inv, "Payment_due_date");
    const right = [...this.lines(t.due, 0, 8.5, rightW, C.muted, 12), ...this.lines(money(val(tot, "Amount_due_for_payment")), 1, 20, rightW, C.ink, 25),
      ...(due ? this.lines(t.dueWhen(date(due)), 0, 8.5, rightW, C.muted, 12) : [])];
    const h = Math.max(Layout.height(left), Layout.height(right));
    this.draw(left, M.l, this.y);
    this.draw(right, M.l + CW, this.y + 2, "r");
    this.y += h + 6;

    // Parties
    const contact = (el: MaybeElement, p: string) => el ? [val(el, p + "contact_point"), val(el, p + "contact_telephone_number"), val(el, p + "contact_email_address")] : [];
    const party = (role: string, name: string, sub: string, addr: string[], cont: string[], w: number): Ln[] | null => {
      if (!name && !addr.length) return null;
      return [...this.lines(role, 1, 7.5, w, C.muted, 13), ...this.lines(name, 1, 9.5, w, C.ink, 12.5), ...this.lines(sub, 0, 8.5, w, C.muted, 11.5),
        ...addr.flatMap(a => this.lines(a, 0, 9, w, C.ink, 12)),
        ...Layout.above(cont.filter(Boolean).flatMap(c => this.lines(c, 0, 8.5, w, C.muted, 11.5)), 4)];
    };
    {
      const n = del ? 3 : 2, gap = 20, w = (CW - gap * (n - 1)) / n;
      const cols = [party(t.fromParty, val(s, "Seller_name"), val(s, "Seller_trading_name"), address(one(s, "SELLER_POSTAL_ADDRESS"), "Seller_"), contact(one(s, "SELLER_CONTACT"), "Seller_"), w),
        party(t.toParty, val(b, "Buyer_name"), val(b, "Buyer_trading_name"), address(one(b, "BUYER_POSTAL_ADDRESS"), "Buyer_"), contact(one(b, "BUYER_CONTACT"), "Buyer_"), w),
        del && party(t.deliverTo, val(del, "Deliver_to_party_name"), val(del, "Deliver_to_location_identifier"), address(one(del, "DELIVER_TO_ADDRESS"), "Deliver_to_"), [], w)]
        .filter((c): c is Ln[] => !!c);
      if (cols.length) { this.section(null); this.columns(cols, Array(cols.length).fill(w), gap); }
    }

    // Details
    const details: [string, string][] = ([
      [t.issueDate, date(val(inv, "Invoice_issue_date"))], [t.dueOn, date(due)],
      [t.servicePeriod, range(val(period, "Invoicing_period_start_date"), val(period, "Invoicing_period_end_date"))],
      [t.deliveryDate, date(val(del, "Actual_delivery_date"))], [t.taxPoint, date(val(inv, "Value_added_tax_point_date"))],
      [t.buyerRef, buyerRefs.join(", ")], [t.order, val(inv, "Purchase_order_reference")], [t.salesOrder, val(inv, "Sales_order_reference")],
      [t.project, val(inv, "Project_reference")], [t.contract, val(inv, "Contract_reference")], [t.despatch, val(inv, "Despatch_advice_reference")],
      [t.receiving, val(inv, "Receiving_advice_reference")], [t.tender, val(inv, "Tender_or_lot_reference")],
      [t.object, val(inv, "Invoiced_object_identifier")], [t.accounting, val(inv, "Buyer_accounting_reference")],
      ...kids(inv, "PRECEDING_INVOICE_REFERENCE").map(p => [t.precedingRef,
        [val(p, "Preceding_Invoice_reference"), date(val(p, "Preceding_Invoice_issue_date"))].filter(Boolean).join(t.dated)]),
    ] as [string, string][]).filter(([, v]) => v);
    if (details.length) { this.section(t.details); this.facts(details); }

    // Notes
    const notes = kids(inv, "INVOICE_NOTE");
    if (notes.length) {
      this.section(t.notes);
      for (const n of notes) {
        let text = val(n, "Invoice_note"), code = val(n, "Invoice_note_subject_code");
        const m = text.match(/^#(\w{3})#\s*/);
        if (m) { code = code || m[1]; text = text.slice(m[0].length); }
        this.note(code ? t.noteSubj[code] || code : "", text);
      }
    }

    // Lines
    if (lines.length) this.linesTable(lines);

    // Totals
    this.section(null);
    this.totals(inv);

    this.payment(inv);
    this.attachments(inv, opts.embedded ?? new Map());
    this.legal(inv);

    // Closing note
    this.y += 14;
    const foot = [t.footnote, opts.xmlName ? t.pdfXmlNote(opts.xmlName) : "", t.pdfCreated].filter(Boolean).join(" ");
    const fl = this.lines(foot, 0, 7.5, CW, C.faint, 10);
    this.need(Layout.height(fl));
    this.y = this.draw(fl, M.l, this.y);

    return this.finish([t.types[type] || t.invoiceOfType(type), t.no(val(inv, "Invoice_number")), val(s, "Seller_name")].filter(Boolean).join("  ·  "));
  }

  // ---------- Lines table ----------
  private static COLS = { pos: 34, qty: 54, price: 66, vat: 34, amount: 70, gap: 7 };
  private linesTable(lines: Element[]) {
    const c = Layout.COLS;
    const desc = CW - c.pos - c.qty - c.price - c.vat - c.amount - 5 * c.gap;
    const x = { pos: M.l, desc: M.l + c.pos + c.gap, qtyR: 0, priceR: 0, vatR: 0, amountR: M.l + CW };
    x.vatR = x.amountR - c.amount - c.gap; x.priceR = x.vatR - c.vat - c.gap; x.qtyR = x.priceR - c.price - c.gap;
    const header = () => {
      const y = this.y + 7;
      const hd = (s: string, px: number, a: "l" | "r") => this.text(this.enc(s.toLocaleUpperCase(t.locale)), px, y, 1, 6.8, C.muted, a, 0.4);
      hd(t.pos, x.pos, "l"); hd(t.item, x.desc, "l"); hd(t.qty, x.qtyR, "r"); hd(t.unitPrice, x.priceR, "r"); hd(t.vat, x.vatR, "r"); hd(t.amount, x.amountR, "r");
      this.y += 13;
      this.hline(M.l, this.y, CW);
      this.y += 2;
    };
    const rows: [Element, number][] = [];
    const collect = (line: Element, depth: number) => { rows.push([line, depth]); for (const s of kids(line, "SUB_INVOICE_LINE")) collect(s, depth + 1); };
    for (const l of lines) collect(l, 0);
    // heading, table header and the first row (or a good part of it) stay together
    const first = this.lineRow(rows[0][0], rows[0][1], x, desc);
    this.section(t.lines, 15 + Math.min(first.h, 200));
    header();
    this.repeatHeader = header;
    first.draw();
    for (const [line, depth] of rows.slice(1)) this.lineRow(line, depth, x, desc).draw();
    this.repeatHeader = null;
  }

  private lineRow(line: Element, depth: number, x: { pos: number; desc: number; qtyR: number; priceR: number; vatR: number; amountR: number }, descW: number) {
    const item = one(line, "ITEM_INFORMATION"), price = one(line, "PRICE_DETAILS"), vat = one(line, "LINE_VAT_INFORMATION");
    const qty = val(line, "Invoiced_quantity"), u = val(line, "Invoiced_quantity_unit_of_measure_code");
    const net = val(price, "Item_net_price"), gross = val(price, "Item_gross_price");
    const baseQ = val(price, "Item_price_base_quantity"), baseU = val(price, "Item_price_base_quantity_unit_of_measure");
    const rate = val(vat, "Invoiced_item_VAT_rate"), cat = val(vat, "Invoiced_item_VAT_category_code");
    const period = one(line, "INVOICE_LINE_PERIOD");
    const meta = ([
      [t.artNo, val(item, "Item_Sellers_identifier")], [t.buyerArtNo, val(item, "Item_Buyers_identifier")],
      [t.gtin, val(item, "Item_standard_identifier")], [t.classification, kids(item, "Item_classification_identifier").map(e => (e.textContent ?? "").trim()).join(", ")],
      [t.origin, val(item, "Item_country_of_origin") && country(val(item, "Item_country_of_origin"))],
      [t.period, range(val(period, "Invoice_line_period_start_date"), val(period, "Invoice_line_period_end_date"))],
      [t.orderLine, val(line, "Referenced_purchase_order_line_reference")], [t.object, val(line, "Invoice_line_object_identifier")],
      [t.accounting, val(line, "Invoice_line_Buyer_accounting_reference")],
      ...kids(item, "ITEM_ATTRIBUTES").map(a => [val(a, "Item_attribute_name"), val(a, "Item_attribute_value")]),
    ] as [string, string][]).filter(([, v]) => v);
    const adj = ([["INVOICE_LINE_ALLOWANCES", "allowance", "−"], ["INVOICE_LINE_CHARGES", "charge", "+"]] as const).flatMap(([group, kind, sign]) =>
      kids(line, group).map(a => {
        const p = `Invoice_line_${kind}_`, perc = val(a, p + "percentage");
        return `${sign} ${val(a, p + "reason") || t[kind]}${perc ? ` (${pct(perc)})` : ""}: ${money(val(a, p + "amount"))}`;
      }));
    const indent = depth * 9;
    const w = descW - indent;
    const descLns = [
      ...this.lines(val(item, "Item_name"), 1, 9, w, C.ink, 12),
      ...[val(item, "Item_description"), val(line, "Invoice_line_note")].filter(Boolean).flatMap(d => this.lines(d, 0, 8.3, w, C.muted, 11)),
      ...(meta.length ? this.lines(meta.map(([k, v]) => `${k}: ${v}`).join("   "), 0, 7.3, w, C.muted, 10) : []),
      ...adj.flatMap(a => this.lines(a, 0, 7.3, w, C.accent, 10)),
    ].map(l => ({ ...l, dx: indent }));
    const cell = (s: string, cw: number, f: Font = 0, size = 9, color = C.ink, lh = 12) => s ? this.lines(s, f, size, cw, color, lh) : [];
    const c = Layout.COLS;
    const qtyLns = cell(qty && `${num(qty)} ${unit(u)}`, c.qty);
    const priceLns = [...(gross && gross !== net ? cell(money(gross), c.price, 0, 7.3, C.faint, 10) : []), ...cell(money(net), c.price),
      ...(baseQ && Number(baseQ) !== 1 ? cell(t.per(`${num(baseQ)} ${unit(baseU)}`), c.price, 0, 7.3, C.faint, 10) : [])];
    const strike = gross && gross !== net;
    const vatLns = cell(cat && cat !== "S" && rate === "" ? t.vatcat[cat] || cat : pct(rate), c.vat);
    const amountLns = cell(money(val(line, "Invoice_line_net_amount")), c.amount);
    const posLns = cell(val(line, "Invoice_line_identifier"), c.pos - indent, 0, 8, C.faint, 11).map(l => ({ ...l, dx: indent }));
    const pad = 5;
    const h = Math.max(...[descLns, qtyLns, priceLns, vatLns, amountLns, posLns].map(Layout.height)) + 2 * pad;

    const drawNumbers = (y: number) => {
      this.draw(posLns, x.pos, y);
      this.draw(qtyLns, x.qtyR, y, "r");
      this.draw(priceLns, x.priceR, y, "r");
      if (strike) { // strike through the list price
        const sw = this.width(priceLns[0].s, 0, 7.3);
        this.hline(x.priceR - sw, y + 4.2, sw, C.faint, 0.5);
      }
      this.draw(vatLns, x.vatR, y, "r");
      this.draw(amountLns, x.amountR, y, "r");
    };
    return { h, draw: () => this.drawRow(h, depth, descLns, drawNumbers, x.desc, pad) };
  }

  private drawRow(h: number, depth: number, descLns: Ln[], drawNumbers: (y: number) => void, descX: number, pad: number) {
    const fullPage = this.bottom - M.t - 30;
    if (h <= fullPage) { // usual case: the row stays together
      this.need(h);
      if (depth) this.rect(M.l, this.y, CW, h, C.soft);
      this.draw(descLns, descX, this.y + pad);
      drawNumbers(this.y + pad);
      this.y += h;
      this.hline(M.l, this.y, CW);
      return;
    }
    // a row longer than a page: numbers on the first part, the description continues on the next pages
    this.need(60);
    drawNumbers(this.y + pad);
    this.y += pad;
    for (const l of descLns) {
      if (this.y + l.lh > this.bottom) this.newPage();
      this.draw([l], descX, this.y);
      this.y += l.lh;
    }
    this.y += pad;
    this.hline(M.l, this.y, CW);
  }

  // ---------- Totals ----------
  private totals(inv: Element) {
    const tot = one(inv, "DOCUMENT_TOTALS");
    const boxW = 260, x0 = M.l + CW - boxW, valW = 100, labW = boxW - valW - 10;
    type Row = { label: Ln[]; value: string; kind: "" | "sep" | "grand" };
    const rows: Row[] = [];
    const row = (label: string, v: string, kind: Row["kind"] = "", small = "") => {
      if (v === "") return;
      const strong = kind !== "";
      rows.push({
        label: [...this.lines(label, strong ? 1 : 0, kind === "grand" ? 10.5 : 9, labW, strong ? C.ink : C.muted, kind === "grand" ? 14 : 12.5),
          ...this.lines(small, 0, 7.3, labW, C.faint, 10)],
        value: v, kind,
      });
    };
    row(t.sumLines, money(val(tot, "Sum_of_Invoice_line_net_amount")));
    for (const [group, kind, label, sign] of [["DOCUMENT_LEVEL_ALLOWANCES", "allowance", t.allowance, "− "], ["DOCUMENT_LEVEL_CHARGES", "charge", t.charge, "+ "]] as const) {
      for (const a of kids(inv, group)) {
        const p = `Document_level_${kind}_`, perc = val(a, p + "percentage");
        row(`${label}: ${val(a, p + "reason") || val(a, p + "reason_code") || ""}`.replace(/: $/, ""), sign + money(val(a, p + "amount")), "",
          perc && t.ofBase(pct(perc), money(val(a, p + "base_amount"))));
      }
    }
    row(t.totalNet, money(val(tot, "Invoice_total_amount_without_VAT")), "sep");
    for (const v of kids(inv, "VAT_BREAKDOWN")) {
      const cat = val(v, "VAT_category_code"), rate = val(v, "VAT_category_rate");
      const why = val(v, "VAT_exemption_reason_text") || val(v, "VAT_exemption_reason_code");
      row(`${t.vat} ${pct(rate || "0")}${t.vatcat[cat] ? " · " + t.vatcat[cat] : ""}`, money(val(v, "VAT_category_tax_amount")), "",
        [t.onBase(money(val(v, "VAT_category_taxable_amount"))), why].filter(Boolean).join(" · "));
    }
    const vatAcc = val(tot, "Invoice_total_VAT_amount_in_accounting_currency");
    if (vatAcc) row(t.vatAccounting, money(vatAcc, val(inv, "VAT_accounting_currency_code") || val(inv, "Invoice_currency_code") || "EUR"));
    row(t.totalGross, money(val(tot, "Invoice_total_amount_with_VAT")), "sep");
    const paid = val(tot, "Paid_amount"), rounding = val(tot, "Rounding_amount");
    if (paid) row(t.paid, "− " + money(paid));
    if (rounding) row(t.rounding, money(rounding));
    row(t.due, money(val(tot, "Amount_due_for_payment")), "grand");

    const rowH = (r: Row) => Layout.height(r.label) + (r.kind === "sep" ? 8 : r.kind === "grand" ? 14 : 2);
    this.need(rows.reduce((h, r) => h + rowH(r), 0));
    for (const r of rows) {
      const h = rowH(r);
      this.need(h);
      let y = this.y;
      if (r.kind === "sep") { this.hline(x0, y + 3, boxW); y += 8; }
      if (r.kind === "grand") { this.y += 6; y += 6; this.rect(x0, y - 4, boxW, h - 4, C.accentSoft); y += 1; }
      const pad = r.kind === "grand" ? 8 : 0;
      this.draw(r.label, x0 + pad, y);
      const l0 = r.label[0];
      this.text(this.enc(r.value), x0 + boxW - pad, y + l0.size * 0.93, r.kind ? 1 : 0, l0.size, C.ink, "r");
      this.y += h;
    }
  }

  // ---------- Payment ----------
  private payment(inv: Element) {
    const gap = 14, w = (CW - gap) / 2, pad = 8, iw = w - 2 * pad;
    const kv = (k: string, v: string) => v ? [...Layout.above(this.lines(k, 0, 7.3, iw, C.muted, 10), 5), ...this.lines(v, 0, 9, iw, C.ink, 12.5)] : [];
    const cards: Ln[][] = [];
    const instructions = kids(inv, "PAYMENT_INSTRUCTIONS");
    const isDebit = (pi: Element) => /^(49|59)$/.test(val(pi, "Payment_means_type_code"));
    const anyDebit = instructions.some(isDebit);
    instructions.forEach((pi, i) => {
      const code = val(pi, "Payment_means_type_code");
      cards.push([
        ...kv(t.paymentMeans, [t.means[code] || t.code(code), val(pi, "Payment_means_text")].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(" · ")),
        ...kids(pi, "CREDIT_TRANSFER").flatMap(ct => [...kv(t.accountName, val(ct, "Payment_account_name")),
          ...kv("IBAN", iban(val(ct, "Payment_account_identifier"))), ...kv("BIC", val(ct, "Payment_service_provider_identifier"))]),
        ...kids(pi, "PAYMENT_CARD_INFORMATION").flatMap(card => {
          const pan = val(card, "Payment_card_primary_account_number");
          return [...kv(t.card, pan && "**** " + pan.slice(-4)), ...kv(t.cardHolder, val(card, "Payment_card_holder_name"))];
        }),
        ...(isDebit(pi) || !anyDebit ? kids(pi, "DIRECT_DEBIT").flatMap(dd => [...kv(t.mandate, val(dd, "Mandate_reference_identifier")),
          ...kv(t.creditorId, val(dd, "Bank_assigned_creditor_identifier")), ...kv(t.debited, iban(val(dd, "Debited_account_identifier")))]) : []),
        ...kids(pi, "Remittance_information").flatMap(r => kv(t.remittance, (r.textContent ?? "").trim())),
        ...(i === 0 ? kv(t.dueOn, date(val(inv, "Payment_due_date"))) : []),
      ]);
    });
    const payee = one(inv, "PAYEE");
    if (payee) cards.push([...kv(t.payee, val(payee, "Payee_name")), ...kv(t.identifier, val(payee, "Payee_identifier")),
      ...kv(t.registration, val(payee, "Payee_legal_registration_identifier"))]);
    for (const tp of kids(inv, "THIRD_PARTY_PAYMENT")) cards.push([...kv(t.thirdParty, val(tp, "Third_party_payment_description") || val(tp, "Third_party_payment_type")),
      ...kv(t.amount, money(val(tp, "Third_party_payment_amount")))]);
    const terms = val(inv, "Payment_terms");
    const filled = cards.filter(c => c.length);
    if (!terms && !filled.length) return;
    this.section(t.payment);
    if (terms) this.note("", terms);
    const spaced = filled.map(c => Layout.above(c, 0)); // no space above the first label
    for (let i = 0; i < spaced.length; i += 2) {
      const pair = spaced.slice(i, i + 2);
      this.columns(pair, pair.map(() => w), gap, pad);
      this.y += gap;
    }
    this.y -= gap;
  }

  // ---------- Attachments ----------
  private attachments(inv: Element, embedded: Map<number, string>) {
    const docs = kids(inv, "ADDITIONAL_SUPPORTING_DOCUMENTS");
    if (!docs.length) return;
    this.section(t.attachments);
    docs.forEach((d, i) => {
      const file = one(d, "Attached_document"), ext = val(d, "External_document_location");
      const ref = val(d, "Supporting_document_reference");
      const name = embedded.get(i) || file?.getAttribute("filename") || ref; // name in the PDF if renamed on embedding
      const kb = file ? Math.max(1, Math.round((file.textContent ?? "").replace(/\s/g, "").length * 0.75 / 1024)) : 0;
      // same check as the viewer: invalid or empty base64
      const broken = !!file && !embedded.has(i) && (() => { try { return !fromBase64(file.textContent ?? "").length; } catch { return true; } })();
      const info = [val(d, "Supporting_document_description"), name !== ref ? ref : "",
        file ? [file.getAttribute("mime_code"), broken ? "" : `${num(String(kb))} KB`, embedded.has(i) ? t.pdfEmbedded : ""].filter(Boolean).join(", ") : "", ext].filter(Boolean).join(" · ");
      const lns = Layout.above([...this.lines(name || t.document, 1, 9, CW, C.ink, 12), ...this.lines(info, 0, 8.3, CW, C.muted, 11),
        ...(broken ? this.lines(t.broken, 1, 8.3, CW - 13, C.warn, 11).map((l, j) => ({ ...l, dx: 13, warn: !j })) : [])], i ? 6 : 0);
      this.columns([lns], [CW], 0);
    });
  }

  // ---------- Tax & legal ----------
  private legal(inv: Element) {
    const s = one(inv, "SELLER"), b = one(inv, "BUYER"), tr = one(inv, "SELLER_TAX_REPRESENTATIVE_PARTY");
    const pairs: [string, string][] = ([
      [t.sellerVat, val(s, "Seller_VAT_identifier")], [t.sellerTax, val(s, "Seller_tax_registration_identifier")],
      [t.register, val(s, "Seller_legal_registration_identifier")],
      [t.sellerId, kids(s, "Seller_identifier").map(e => (e.textContent ?? "").trim()).join(", ")],
      [t.sellerAddr, val(s, "Seller_electronic_address")],
      [t.buyerVat, val(b, "Buyer_VAT_identifier")], [t.buyerId, val(b, "Buyer_identifier")],
      [t.buyerReg, val(b, "Buyer_legal_registration_identifier")], [t.buyerAddr, val(b, "Buyer_electronic_address")],
      [t.taxRep, tr ? [val(tr, "Seller_tax_representative_name"), val(tr, "Seller_tax_representative_VAT_identifier")].filter(Boolean).join(" · ") : ""],
    ] as [string, string][]).filter(([, v]) => v);
    const legalInfo = val(s, "Seller_additional_legal_information");
    if (!pairs.length && !legalInfo) return;
    this.section(t.legal);
    this.facts(pairs);
    if (legalInfo) {
      this.y += 10;
      for (const l of this.lines(legalInfo, 0, 8.5, CW, C.muted, 11.5)) { this.need(l.lh); this.y = this.draw([l], M.l, this.y); }
    }
  }
}
