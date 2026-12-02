// Viewer page: file selection and rendering of the XRechnung data model.
// User-facing texts come in German and English (dictionaries `de` / `en` in format.ts); code and comments are English.
import { toXr, SUPPORTED_VERSION, type Syntax } from "./xr/index.ts";
import { de, en, t, setLang, CUR, setCurrency, kids, one, val, type MaybeElement,
  money, num, pct, date, range, country, iban, unit, address } from "./format.ts";

// KoSIT's field labels for "Alle Angaben" (data only); the newest package in spec/ wins
const l10n = import.meta.glob<string>("../spec/*-visualization-*/xsl/l10n/{de,en}.xml", { query: "?raw", import: "default", eager: true });
const labels = (lang: string): Record<string, string> => Object.fromEntries(
  [...new DOMParser().parseFromString(l10n[Object.keys(l10n).filter(k => k.endsWith(`/${lang}.xml`)).sort().at(-1)!], "application/xml").getElementsByTagName("entry")]
    .map(e => [e.getAttribute("key") ?? "", (e.textContent ?? "").replace(/\s+/g, " ").trim()]));
const IS_ARTIFACT = window.top !== window.self; // embedded (Claude artifact): no downloads

const byId = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;

// Settings survive reloads where storage is allowed (file:// and sandboxed frames may refuse it)
const stored = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const store = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* not persisted */ } };

setLang(stored("lang") ?? navigator.language);
let LABELS = labels(t.lang);

// ---------- UBL/CII -> XRechnung data model (own parsers in src/xr, checked against the KoSIT stylesheets) ----------
interface Model { inv: Element; syntax: Syntax; src: Document; raw: Uint8Array<ArrayBuffer> }

function toModel(raw: Uint8Array<ArrayBuffer>): Model {
  const src = new DOMParser().parseFromString(new TextDecoder().decode(raw), "application/xml");
  if (src.querySelector("parsererror")) throw new Error(t.notXml);
  const r = toXr(src);
  if (!r) throw new Error(t.unknownFormat(src.documentElement.nodeName));
  return { inv: r.model.documentElement, syntax: r.syntax, src, raw }; // raw: embedded byte for byte in the ZUGFeRD PDF
}


type Child = Node | string | null | undefined | false | Child[];
type Attrs = Record<string, string | null | undefined | false | ((e: Event) => void)>;
const flatten = (children: Child[]): (Node | string)[] =>
  children.flatMap(c => Array.isArray(c) ? flatten(c) : c == null || c === false || c === "" ? [] : [c]);

/** Creates an element; "on…" attributes become event listeners, falsy children are skipped. */
function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs?: Attrs | null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v == null || v === false) continue;
    if (typeof v === "function") el.addEventListener(k.slice(2), v); else el.setAttribute(k, v);
  }
  el.append(...flatten(children));
  return el;
}

async function copy(text: string, btn: HTMLElement) {
  try { await navigator.clipboard.writeText(text); btn.textContent = t.copied; }
  catch { btn.textContent = t.copyFailed; }
  setTimeout(() => (btn.textContent = t.copy), 1500);
}
const copyBtn = (text: string) => h("button", { class: "copy", type: "button", onclick: e => copy(text, e.currentTarget as HTMLElement) }, t.copy);

// ---------- Building blocks ----------
function party(role: string, name: string, sub: string, lines: string[], contact: string[]) {
  if (!name && !lines.length) return null;
  const contacts = contact.filter(Boolean);
  return h("div", { class: "party" },
    h("div", { class: "role" }, role),
    h("div", { class: "name" }, name),
    sub && h("div", { class: "sub" }, sub),
    lines.map(l => h("div", null, l)),
    contacts.length ? h("div", { class: "contact" }, contacts.map(c => h("div", null, c))) : null);
}

function facts(pairs: [string, string][]) {
  const items = pairs.filter(([, v]) => v);
  return items.length ? h("dl", { class: "facts" }, items.map(([k, v]) => h("div", null, h("dt", null, k), h("dd", null, v)))) : null;
}

function sec(title: string | null, ...content: Child[]) {
  const c = flatten(content);
  return c.length ? h("section", { class: "sec" }, title && h("h3", null, title), c) : null;
}

/** Allowances and charges of one invoice line */
function adjustments(line: Element) {
  return ([["INVOICE_LINE_ALLOWANCES", "allowance", "−"], ["INVOICE_LINE_CHARGES", "charge", "+"]] as const).flatMap(([group, kind, sign]) =>
    kids(line, group).map(a => {
      const p = `Invoice_line_${kind}_`;
      const reason = val(a, p + "reason") || t[kind];
      const perc = val(a, p + "percentage");
      return h("div", { class: "adj" }, `${sign} ${reason}${perc ? ` (${pct(perc)})` : ""}: ${money(val(a, p + "amount"))}`);
    }));
}

function lineRows(line: Element, depth = 0): HTMLTableRowElement[] {
  const item = one(line, "ITEM_INFORMATION"), price = one(line, "PRICE_DETAILS"), vat = one(line, "LINE_VAT_INFORMATION");
  const subs = kids(line, "SUB_INVOICE_LINE");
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
  const desc = [val(item, "Item_description"), val(line, "Invoice_line_note")].filter(Boolean);
  const row = h("tr", { class: [depth ? "sub" : "", subs.length ? "group" : ""].join(" ") },
    h("td", { class: "pos", style: depth ? `padding-left:${depth * 1.1}rem` : null }, val(line, "Invoice_line_identifier")),
    h("td", null,
      h("div", { class: "item" }, val(item, "Item_name")),
      desc.map(d => h("div", { class: "desc" }, d)),
      meta.length ? h("div", { class: "meta" }, meta.map(([k, v]) => h("span", null, h("b", null, k + " "), v))) : null,
      adjustments(line)),
    h("td", { class: "r", "data-l": t.qty }, qty && `${num(qty)} ${unit(u)}`),
    h("td", { class: "r", "data-l": t.unitPrice },
      gross && gross !== net ? h("span", { class: "strike" }, money(gross)) : null, money(net),
      baseQ && Number(baseQ) !== 1 ? h("span", { class: "per" }, t.per(`${num(baseQ)} ${unit(baseU)}`)) : null),
    h("td", { class: "r", "data-l": t.vat }, cat && cat !== "S" && rate === "" ? t.vatcat[cat] || cat : pct(rate)),
    h("td", { class: "r amount", "data-l": t.amount }, money(val(line, "Invoice_line_net_amount"))));
  return [row, ...subs.flatMap(s => lineRows(s, depth + 1))];
}

function totals(inv: Element) {
  const tot = one(inv, "DOCUMENT_TOTALS");
  const row = (label: string, v: string, cls = "", small = "") => v === "" ? null :
    h("div", { class: "row " + cls }, h("span", null, label, small && h("small", null, small)), h("span", null, v));
  const docAdj = (group: string, kind: string, label: string, sign: string) => kids(inv, group).map(a => {
    const p = `Document_level_${kind}_`, perc = val(a, p + "percentage");
    return row(`${label}: ${val(a, p + "reason") || val(a, p + "reason_code") || ""}`.replace(/: $/, ""),
      sign + money(val(a, p + "amount")), "", perc && t.ofBase(pct(perc), money(val(a, p + "base_amount"))));
  });
  const vats = kids(inv, "VAT_BREAKDOWN").map(v => {
    const cat = val(v, "VAT_category_code"), rate = val(v, "VAT_category_rate");
    const why = val(v, "VAT_exemption_reason_text") || val(v, "VAT_exemption_reason_code");
    return row(`${t.vat} ${pct(rate || "0")}${t.vatcat[cat] ? " · " + t.vatcat[cat] : ""}`, money(val(v, "VAT_category_tax_amount")), "",
      [t.onBase(money(val(v, "VAT_category_taxable_amount"))), why].filter(Boolean).join(" · "));
  });
  const paid = val(tot, "Paid_amount"), rounding = val(tot, "Rounding_amount");
  const vatAcc = val(tot, "Invoice_total_VAT_amount_in_accounting_currency");
  return h("div", { class: "totals" },
    row(t.sumLines, money(val(tot, "Sum_of_Invoice_line_net_amount"))),
    docAdj("DOCUMENT_LEVEL_ALLOWANCES", "allowance", t.allowance, "− "),
    docAdj("DOCUMENT_LEVEL_CHARGES", "charge", t.charge, "+ "),
    row(t.totalNet, money(val(tot, "Invoice_total_amount_without_VAT")), "sep strong"),
    vats,
    vatAcc && row(t.vatAccounting, money(vatAcc, val(inv, "VAT_accounting_currency_code") || CUR)),
    row(t.totalGross, money(val(tot, "Invoice_total_amount_with_VAT")), "sep strong"),
    paid && row(t.paid, "− " + money(paid)),
    rounding && row(t.rounding, money(rounding)),
    row(t.due, money(val(tot, "Amount_due_for_payment")), "grand"));
}

function payment(inv: Element) {
  const kv = (k: string, v: string, copyable = false, mono = false, spaces = true): Child[] => v ? [h("div", { class: "k" }, k),
    h("div", { class: "v" }, h("span", { class: mono ? "mono" : null }, v), copyable && copyBtn(v.replace(/\s/g, spaces ? " " : "")))] : [];
  const cards: HTMLElement[] = [];
  const instructions = kids(inv, "PAYMENT_INSTRUCTIONS");
  const isDebit = (pi: Element) => /^(49|59)$/.test(val(pi, "Payment_means_type_code"));
  // KoSIT's CII mapping attaches BG-19 to every payment means; show it only with direct debit, unless there is none
  const anyDebit = instructions.some(isDebit);
  instructions.forEach((pi, i) => { // one card per payment means (BG-16) with all its details
    const code = val(pi, "Payment_means_type_code");
    cards.push(h("div", { class: "card" },
      kv(t.paymentMeans, [t.means[code] || t.code(code), val(pi, "Payment_means_text")].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(" · ")),
      kids(pi, "CREDIT_TRANSFER").map(ct => [
        kv(t.accountName, val(ct, "Payment_account_name")),
        kv("IBAN", iban(val(ct, "Payment_account_identifier")), true, true, false),
        kv("BIC", val(ct, "Payment_service_provider_identifier"), false, true)]),
      kids(pi, "PAYMENT_CARD_INFORMATION").map(card => {
        const pan = val(card, "Payment_card_primary_account_number");
        return [kv(t.card, pan && "•••• " + pan.slice(-4)), kv(t.cardHolder, val(card, "Payment_card_holder_name"))];
      }),
      (isDebit(pi) || !anyDebit) && kids(pi, "DIRECT_DEBIT").map(dd => [
        kv(t.mandate, val(dd, "Mandate_reference_identifier"), true, true),
        kv(t.creditorId, val(dd, "Bank_assigned_creditor_identifier"), false, true),
        kv(t.debited, iban(val(dd, "Debited_account_identifier")), false, true)]),
      kids(pi, "Remittance_information").map(r => kv(t.remittance, (r.textContent ?? "").trim(), true)),
      i === 0 && kv(t.dueOn, date(val(inv, "Payment_due_date")))));
  });
  const payee = one(inv, "PAYEE");
  if (payee) cards.push(h("div", { class: "card" }, kv(t.payee, val(payee, "Payee_name")), kv(t.identifier, val(payee, "Payee_identifier")),
    kv(t.registration, val(payee, "Payee_legal_registration_identifier"))));
  for (const tp of kids(inv, "THIRD_PARTY_PAYMENT")) cards.push(h("div", { class: "card" },
    kv(t.thirdParty, val(tp, "Third_party_payment_description") || val(tp, "Third_party_payment_type")),
    kv(t.amount, money(val(tp, "Third_party_payment_amount")))));
  const terms = val(inv, "Payment_terms");
  return sec(t.payment, terms && h("div", { class: "note" }, terms), cards.length ? h("div", { class: "cards" }, cards) : null);
}

function notes(inv: Element) {
  return kids(inv, "INVOICE_NOTE").map(n => {
    let text = val(n, "Invoice_note"), code = val(n, "Invoice_note_subject_code");
    const m = text.match(/^#(\w{3})#\s*/); // UBL notes may carry the subject code inline as "#ADU#…"
    if (m) { code = code || m[1]; text = text.slice(m[0].length); }
    return h("div", { class: "note" }, code && h("span", { class: "chip" }, t.noteSubj[code] || code), text);
  });
}

const blobUrls: string[] = []; // re-rendering on a language switch would otherwise leak the attachment blobs
function attachments(inv: Element) {
  blobUrls.splice(0).forEach(u => URL.revokeObjectURL(u));
  return kids(inv, "ADDITIONAL_SUPPORTING_DOCUMENTS").map(d => {
    const file = one(d, "Attached_document"), ext = val(d, "External_document_location");
    const ref = val(d, "Supporting_document_reference");
    const name = file?.getAttribute("filename") || ref;
    const mime = file?.getAttribute("mime_code") || "";
    const viewable = /^(application\/pdf|image\/(png|jpeg|gif))$/.test(mime);
    let url: string | null = null;
    if (file) try {
      const bin = Uint8Array.from(atob((file.textContent ?? "").replace(/\s/g, "")), c => c.charCodeAt(0));
      if (!bin.length) throw new Error("empty attachment");
      // only whitelisted types keep their MIME type: a text/html blob opened in a tab would run on the viewer's origin
      url = URL.createObjectURL(new Blob([bin], { type: viewable ? mime : "application/octet-stream" }));
      blobUrls.push(url);
    } catch { /* invalid base64: list the attachment without actions instead of failing the whole invoice */ }
    const label = (name.split(".").pop() || "DOC").slice(0, 4).toUpperCase();
    return h("div", { class: "att" },
      h("div", { class: "ico" }, file ? label : "REF"),
      h("div", { class: "info" }, h("div", null, name || t.document),
        h("div", null, [val(d, "Supporting_document_description"), name !== ref ? ref : ""].filter(Boolean).join(" · "))),
      h("div", { class: "acts" },
        url && !IS_ARTIFACT && viewable && h("a", { class: "btn", href: url, target: "_blank", rel: "noopener" }, t.open),
        url && !IS_ARTIFACT && h("a", { class: "btn", href: url, download: name || t.attachmentName }, t.save),
        url && IS_ARTIFACT && h("small", null, t.embedded),
        file && !url && h("span", { class: "chip warn icon" }, t.broken),
        /^https?:\/\//i.test(ext) && h("a", { class: "btn", href: ext, target: "_blank", rel: "noopener noreferrer" }, "Link ↗")));
  });
}

function legal(inv: Element) {
  const s = one(inv, "SELLER"), b = one(inv, "BUYER"), tr = one(inv, "SELLER_TAX_REPRESENTATIVE_PARTY");
  const legalInfo = val(s, "Seller_additional_legal_information");
  return sec(t.legal, facts([
    [t.sellerVat, val(s, "Seller_VAT_identifier")], [t.sellerTax, val(s, "Seller_tax_registration_identifier")],
    [t.register, val(s, "Seller_legal_registration_identifier")],
    [t.sellerId, kids(s, "Seller_identifier").map(e => (e.textContent ?? "").trim()).join(", ")],
    [t.sellerAddr, val(s, "Seller_electronic_address")],
    [t.buyerVat, val(b, "Buyer_VAT_identifier")], [t.buyerId, val(b, "Buyer_identifier")],
    [t.buyerReg, val(b, "Buyer_legal_registration_identifier")], [t.buyerAddr, val(b, "Buyer_electronic_address")],
    [t.taxRep, tr ? [val(tr, "Seller_tax_representative_name"), val(tr, "Seller_tax_representative_VAT_identifier")].filter(Boolean).join(" · ") : ""],
  ]), legalInfo && h("p", { class: "desc", style: "color:var(--muted);margin:1rem 0 0;font-size:.9rem" }, legalInfo));
}

/** All fields of the model with labels and BT/BG numbers */
function tree(el: Element): HTMLElement[] {
  return [...el.children].map(c => {
    const id = c.getAttributeNS(c.namespaceURI, "id") || c.getAttribute("xr:id") || "";
    if (c.children.length) {
      return h("div", null, h("div", { class: "gname" }, t.groups[c.localName] || c.localName, h("span", { class: "bt" }, id)), h("div", { class: "grp" }, tree(c)));
    }
    let v = (c.textContent ?? "").trim();
    if (c.localName === "Attached_document") v = t.embeddedFile(Math.round(v.length * 0.75 / 1024));
    const scheme = c.getAttribute("scheme_identifier");
    return h("div", { class: "leaf" }, h("span", null, LABELS["xr:" + c.localName] || c.localName.replace(/_/g, " "), h("span", { class: "bt" }, id)),
      h("span", null, v, scheme && h("span", { class: "bt" }, t.scheme(scheme))));
  });
}

/** Values of the source file missing from the model: new fields of later versions or data outside the standard.
 *  Compared by value, not by path. */
function unmapped(src: Document, inv: Element, alsoShown: string[]): [string, string][] {
  const norm = (v: string) => v.replace(/\s+/g, " ").trim();
  const have = new Set(alsoShown);
  for (const e of inv.querySelectorAll("*")) if (!e.children.length) {
    const v = norm(e.textContent ?? ""); have.add(v); have.add(v.replace(/-/g, "")); // CII date 20190515 = model 2019-05-15
  }
  const out: [string, string][] = [];
  (function walk(el: Element, path: string) {
    for (const c of el.children) {
      const p = path ? path + " › " + c.localName : c.localName;
      if (c.children.length) { walk(c, p); continue; }
      const v = norm(c.textContent ?? "");
      // technical qualifiers (document type, tax scheme, yes/no flags) only steer the mapping
      const qualifier = /Indicator$|^(TypeCode|DocumentTypeCode|ReferenceTypeCode)$/.test(c.localName) || el.localName === "TaxScheme";
      if (!v || qualifier || have.has(v) || have.has(v.replace(/([+-]\d\d:\d\d|Z)$/, ""))) continue;
      out.push([p, v.length > 300 ? v.slice(0, 300) + " …" : v]);
    }
  })(src.documentElement, "");
  return out;
}

// Insert invoice lines in steps: the first ones immediately, the rest in batches, so large invoices
// appear quickly and the page stays responsive.
const FIRST_LINES = 200, BATCH_LINES = 1000;
function linesTable(lines: Element[]): Child {
  const tbody = h("tbody", null, lines.slice(0, FIRST_LINES).flatMap(l => lineRows(l)));
  const table = h("div", { class: "table-wrap" }, h("table", { class: "lines" },
    h("thead", null, h("tr", null, h("th", null, t.pos), h("th", null, t.item), h("th", { class: "r" }, t.qty),
      h("th", { class: "r" }, t.unitPrice), h("th", { class: "r" }, t.vat), h("th", { class: "r" }, t.amount))),
    tbody));
  if (lines.length <= FIRST_LINES) return table;
  const progress = h("p", { class: "hint", role: "status" });
  let done = FIRST_LINES;
  const report = () => { progress.textContent = t.loading(num(String(done)), num(String(lines.length))); };
  const step = () => {
    if (!tbody.isConnected) return; // another file was opened meanwhile
    tbody.append(...lines.slice(done, done += BATCH_LINES).flatMap(l => lineRows(l)));
    if (done < lines.length) { report(); setTimeout(step); } else progress.remove();
  };
  report();
  setTimeout(step);
  return [table, progress];
}

// "Weitere Angaben" walks the whole source file; to show large invoices sooner, the section is added
// right after the first view.
function extraSection(src: Document, inv: Element, alsoShown: string[], newer: boolean) {
  const slot = h("div", { class: "pending-extra", hidden: "" });
  setTimeout(() => {
    if (!slot.isConnected) return; // another file was opened meanwhile
    const extra = unmapped(src, inv, alsoShown);
    if (!extra.length) return slot.remove();
    slot.replaceWith(sec(t.extra,
      h("p", { class: "hint" }, newer ? t.extraNewer : t.extraOther),
      h("details", { class: "all", open: newer ? "" : null }, h("summary", null, t.showExtra(extra.length)),
        h("div", { class: "tree" }, extra.map(([p, v]) => h("div", { class: "leaf" }, h("span", null, p), h("span", null, v))))))!);
  });
  return slot;
}

// ---------- Invoice ----------
function render({ inv, syntax, src }: Model) {
  setCurrency(val(inv, "Invoice_currency_code") || "EUR");
  const s = one(inv, "SELLER"), b = one(inv, "BUYER"), del = one(inv, "DELIVERY_INFORMATION");
  const tot = one(inv, "DOCUMENT_TOTALS");
  const type = val(inv, "Invoice_type_code");
  const spec = val(inv, "PROCESS_CONTROL/Specification_identifier");
  const xrv = spec.match(/xrechnung_(\d+\.\d+)/), enYear = spec.match(/en16931:(\d{4})/);
  // shortcut: standard year per supported version is hard-wired (3.x = 2017, from 4.0 = 2026); extend for a new edition of the standard
  const newer = xrv ? Number(xrv[1]) > SUPPORTED_VERSION : !!enYear && Number(enYear[1]) > (SUPPORTED_VERSION >= 4 ? 2026 : 2017);
  // EN 16931:2026 (UBL 2.5) moves BT-10 to cac:BuyerAssignedReference, unknown to the 3.0 mapping
  const buyerRefs = val(inv, "Buyer_reference") ? [val(inv, "Buyer_reference")]
    : [...src.getElementsByTagNameNS("*", "BuyerAssignedReference")].map(e => val(e, "BuyerReference")).filter(Boolean);
  const period = one(inv, "INVOICING_PERIOD");
  const lines = kids(inv, "INVOICE_LINE");
  const contact = (el: MaybeElement, p: string) => el ? [val(el, p + "contact_point"), val(el, p + "contact_telephone_number"), val(el, p + "contact_email_address")] : [];

  return h("div", null,
    newer && h("div", { class: "notice", role: "note" },
      h("b", null, t.newerHead(xrv ? "XRechnung " + xrv[1] : "EN 16931:" + enYear![1])),
      t.newerBody(SUPPORTED_VERSION.toFixed(1)), t.newerRest),
    h("article", { class: "paper" },
      h("section", { class: "sec head" },
        h("div", null,
          h("div", { class: "eyebrow" }, t.types[type] || t.invoiceOfType(type)),
          h("h1", null, t.no(val(inv, "Invoice_number"))),
          h("div", { class: "chips" },
            h("span", { class: "chip accent" }, xrv ? `XRechnung ${xrv[1]}` : "EN 16931" + (enYear ? ":" + enYear[1] : "")),
            newer && h("span", { class: "chip warn" }, t.preview),
            /extension/i.test(spec) && h("span", { class: "chip" }, "Extension"),
            h("span", { class: "chip" }, syntax), h("span", { class: "chip" }, CUR),
            h("span", { class: "chip" }, t.positions(lines.length)))),
        h("div", { class: "due" },
          h("div", { class: "label" }, t.due),
          h("div", { class: "big" }, money(val(tot, "Amount_due_for_payment"))),
          val(inv, "Payment_due_date") && h("div", { class: "when" }, t.dueWhen(date(val(inv, "Payment_due_date")))))),
      sec(null, h("div", { class: "parties" },
        party(t.fromParty, val(s, "Seller_name"), val(s, "Seller_trading_name"), address(one(s, "SELLER_POSTAL_ADDRESS"), "Seller_"), contact(one(s, "SELLER_CONTACT"), "Seller_")),
        party(t.toParty, val(b, "Buyer_name"), val(b, "Buyer_trading_name"), address(one(b, "BUYER_POSTAL_ADDRESS"), "Buyer_"), contact(one(b, "BUYER_CONTACT"), "Buyer_")),
        del && party(t.deliverTo, val(del, "Deliver_to_party_name"), val(del, "Deliver_to_location_identifier"), address(one(del, "DELIVER_TO_ADDRESS"), "Deliver_to_"), []))),
      sec(t.details, facts([
        [t.issueDate, date(val(inv, "Invoice_issue_date"))],
        [t.dueOn, date(val(inv, "Payment_due_date"))],
        [t.servicePeriod, range(val(period, "Invoicing_period_start_date"), val(period, "Invoicing_period_end_date"))],
        [t.deliveryDate, date(val(del, "Actual_delivery_date"))],
        [t.taxPoint, date(val(inv, "Value_added_tax_point_date"))],
        [t.buyerRef, buyerRefs.join(", ")],
        [t.order, val(inv, "Purchase_order_reference")],
        [t.salesOrder, val(inv, "Sales_order_reference")],
        [t.project, val(inv, "Project_reference")],
        [t.contract, val(inv, "Contract_reference")],
        [t.despatch, val(inv, "Despatch_advice_reference")],
        [t.receiving, val(inv, "Receiving_advice_reference")],
        [t.tender, val(inv, "Tender_or_lot_reference")],
        [t.object, val(inv, "Invoiced_object_identifier")],
        [t.accounting, val(inv, "Buyer_accounting_reference")],
        ...kids(inv, "PRECEDING_INVOICE_REFERENCE").map((p): [string, string] =>
          [t.precedingRef, [val(p, "Preceding_Invoice_reference"), date(val(p, "Preceding_Invoice_issue_date"))].filter(Boolean).join(t.dated)]),
      ])),
      sec(t.notes, notes(inv)),
      sec(t.lines, linesTable(lines)),
      sec(null, totals(inv)),
      payment(inv),
      sec(t.attachments, attachments(inv)),
      legal(inv),
      extraSection(src, inv, buyerRefs, newer),
      h("section", { class: "sec noprint" }, h("details", { class: "all", ontoggle: e => { // built on first open: large invoices have very many fields
        const d = e.currentTarget as HTMLDetailsElement;
        if (d.open && !d.querySelector(".tree")) d.append(h("div", { class: "tree" }, tree(inv)));
      } }, h("summary", null, t.all)))),
    h("p", { class: "footnote noprint" }, t.footnote));
}

// ---------- App ----------
const main = byId<HTMLElement>("main"), input = byId<HTMLInputElement>("file");
const langBtn = byId<HTMLButtonElement>("lang"), themeBtn = byId<HTMLButtonElement>("theme");
let current: Model | null = null; // kept to re-render after a language switch

function empty(err?: string) {
  const icon = document.querySelector(".brand svg")!.cloneNode(true) as SVGElement;
  icon.setAttribute("width", "48"); icon.setAttribute("height", "48");
  main.replaceChildren(...flatten([
    err ? h("div", { class: "error", role: "alert" }, err) : null,
    h("div", { class: "drop" }, icon,
      h("h2", null, t.emptyTitle),
      h("p", null, t.emptyText),
      h("button", { class: "btn-primary", type: "button", onclick: () => input.click() }, t.choose),
      h("small", null, t.emptySmall)),
  ]));
}

function showModel(model: Model) {
  main.replaceChildren(render(model));
  document.title = `${val(model.inv, "Invoice_number")} · ${t.title}`;
}

let loading = 0;
async function show(file: File) {
  const id = ++loading;
  byId("fname").textContent = file.name;
  try {
    const raw = new Uint8Array(await file.arrayBuffer());
    if (id !== loading) return; // a newer file was opened while this one was being read
    current = toModel(raw);
    showModel(current);
    pdfWrap.hidden = IS_ARTIFACT;
    applyPdfTexts();
    window.scrollTo(0, 0);
  } catch (e) {
    if (id !== loading) return;
    console.error(e);
    current = null;
    pdfWrap.hidden = true;
    empty(t.failed(e instanceof Error ? e.message : String(e)));
  }
}

function applyLang() {
  document.documentElement.lang = t.lang;
  applyPdfTexts();
  byId("open").title = t.openFile; byId("open").setAttribute("aria-label", t.openFile);
  byId("lang-code").textContent = t.other; langBtn.title = t.otherTitle; langBtn.lang = t.other.toLowerCase();
  applyTheme();
  if (current) showModel(current); else { document.title = t.appTitle; if (!main.querySelector(".error")) empty(); }
}

// ---------- PDF export (code in src/pdf, loaded on first use) ----------
// Not offered in the Claude artifact: downloads are blocked there.
const pdfWrap = byId<HTMLElement>("pdf-wrap"), pdfBtn = byId<HTMLButtonElement>("pdf"), pdfMenu = byId<HTMLElement>("pdf-menu");
const pdfItems = { visual: byId<HTMLButtonElement>("pdf-visual"), zugferd: byId<HTMLButtonElement>("pdf-zugferd") };
let pdfBusy = false;

function applyPdfTexts() {
  pdfBtn.title = t.pdfTitle; pdfBtn.setAttribute("aria-label", pdfBusy ? t.pdfBusy : t.pdfTitle);
  byId("pdf-label").textContent = pdfBusy ? t.pdfBusy : t.pdf;
  const set = (b: HTMLButtonElement, title: string, hint: string) => { b.querySelector("b")!.textContent = title; b.querySelector("small")!.textContent = hint; };
  const cii = current?.syntax === "CII";
  set(pdfItems.visual, t.pdfVisual, t.pdfVisualHint);
  set(pdfItems.zugferd, t.pdfZugferd, cii ? t.pdfZugferdHint : t.pdfZugferdUbl);
  pdfItems.zugferd.disabled = !cii; // ZUGFeRD carries CII; UBL would need a conversion
}

function menu(open: boolean) {
  pdfMenu.hidden = !open;
  pdfBtn.setAttribute("aria-expanded", String(open));
  if (open) pdfMenu.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
}
pdfBtn.onclick = () => menu(pdfMenu.hidden !== false);
addEventListener("click", e => { if (!pdfMenu.hidden && !pdfWrap.contains(e.target as Node)) menu(false); });
pdfWrap.addEventListener("keydown", e => {
  if (pdfMenu.hidden) return;
  if (e.key === "Escape") { menu(false); pdfBtn.focus(); return; }
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  e.preventDefault();
  const items = [...pdfMenu.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
  const i = items.indexOf(document.activeElement as HTMLButtonElement);
  items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
});

/** Message above the invoice (yellow notice or red error); replaced by the next export. */
function pdfMessage(kind: "notice" | "error", text: string) {
  main.querySelector(".pdf-msg")?.remove();
  main.prepend(h("div", { class: `${kind} pdf-msg`, role: kind === "error" ? "alert" : "status" }, text));
}

async function exportPdf(mode: "visual" | "zugferd") {
  menu(false);
  const model = current;
  if (!model || pdfBusy) return;
  pdfBusy = true; pdfBtn.disabled = true; pdfBtn.setAttribute("aria-busy", "true"); applyPdfTexts();
  main.querySelector(".pdf-msg")?.remove();
  try {
    const { createPdf } = await import("./pdf/index.ts");
    const res = await createPdf(model, mode, model.raw);
    const url = URL.createObjectURL(new Blob([res.pdf], { type: "application/pdf" }));
    const a = h("a", { href: url, download: res.fileName, hidden: "" });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    if (res.missing.length) pdfMessage("notice", t.pdfMissing(res.missing.join(" ")));
  } catch (e) {
    console.error(e);
    pdfMessage("error", t.pdfFailed(e instanceof Error ? e.message : String(e)));
  } finally {
    pdfBusy = false; pdfBtn.disabled = false; pdfBtn.removeAttribute("aria-busy"); applyPdfTexts();
  }
}
pdfItems.visual.onclick = () => exportPdf("visual");
pdfItems.zugferd.onclick = () => exportPdf("zugferd");

// Theme: follows the system until the user picks one; data-theme is what the CSS overrides key on
const prefersDark = matchMedia("(prefers-color-scheme: dark)");
const isDark = () => (document.documentElement.dataset.theme ?? (prefersDark.matches ? "dark" : "light")) === "dark";
function applyTheme() {
  const theme = stored("theme");
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
  const [moon, sun] = themeBtn.querySelectorAll("svg");
  moon.toggleAttribute("hidden", isDark()); sun.toggleAttribute("hidden", !isDark()); // icon of the theme a click switches to
  const label = t.theme[isDark() ? "light" : "dark"];
  themeBtn.title = label; themeBtn.setAttribute("aria-label", label);
}

themeBtn.onclick = () => { document.documentElement.dataset.theme = isDark() ? "light" : "dark"; store("theme", document.documentElement.dataset.theme); applyTheme(); };
prefersDark.onchange = applyTheme;
langBtn.onclick = () => { setLang(t === de ? en.lang : de.lang); LABELS = labels(t.lang); store("lang", t.lang); applyLang(); };
byId("open").onclick = () => input.click();
input.onchange = () => { if (input.files?.[0]) show(input.files[0]); input.value = ""; };
addEventListener("dragover", e => { e.preventDefault(); document.body.classList.add("over"); });
addEventListener("dragleave", e => { if (!e.relatedTarget) document.body.classList.remove("over"); });
addEventListener("drop", e => { e.preventDefault(); document.body.classList.remove("over"); if (e.dataTransfer?.files[0]) show(e.dataTransfer.files[0]); });
applyLang();
