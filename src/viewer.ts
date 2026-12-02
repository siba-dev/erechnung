// Viewer page: file selection and rendering of the XRechnung data model.
// User-facing texts come in German and English (dictionaries `de` / `en` below); code and comments are English.
import { toXr, SUPPORTED_VERSION, type Syntax } from "./xr/index.ts";

// KoSIT's field labels for "Alle Angaben" (data only); the newest package in spec/ wins
const l10n = import.meta.glob<string>("../spec/*-visualization-*/xsl/l10n/{de,en}.xml", { query: "?raw", import: "default", eager: true });
const labels = (lang: string): Record<string, string> => Object.fromEntries(
  [...new DOMParser().parseFromString(l10n[Object.keys(l10n).filter(k => k.endsWith(`/${lang}.xml`)).sort().at(-1)!], "application/xml").getElementsByTagName("entry")]
    .map(e => [e.getAttribute("key") ?? "", (e.textContent ?? "").replace(/\s+/g, " ").trim()]));
const IS_ARTIFACT = window.top !== window.self; // embedded (Claude artifact): no printing, no downloads

const byId = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;

// ---------- Texts ----------
const de = {
  locale: "de-DE", lang: "de", other: "EN", otherTitle: "Switch to English",
  theme: { light: "Helles Design", dark: "Dunkles Design" }, // label of the theme it switches to
  print: "Drucken", openFile: "Datei öffnen", title: "E-Rechnung", appTitle: "XRechnung Viewer",
  notXml: "Die Datei ist kein gültiges XML.",
  unknownFormat: (root: string) => `Unbekanntes Format <${root}>. Unterstützt werden UBL-Invoice, UBL-CreditNote und UN/CEFACT CII.`,
  copied: "Kopiert ✓", copyFailed: "Nicht möglich", copy: "Kopieren",
  from: (d: string) => `ab ${d}`, until: (d: string) => `bis ${d}`,
  allowance: "Nachlass", charge: "Zuschlag",
  artNo: "Art.-Nr.", buyerArtNo: "Kunden-Art.-Nr.", gtin: "GTIN/ID", classification: "Klassifikation", origin: "Herkunft",
  period: "Zeitraum", orderLine: "Bestellposition", object: "Objekt", accounting: "Kontierung",
  pos: "Pos.", item: "Bezeichnung", qty: "Menge", unitPrice: "Einzelpreis", vat: "USt", amount: "Betrag",
  per: (q: string) => `je ${q}`,
  ofBase: (p: string, base: string) => `${p} von ${base}`, onBase: (base: string) => `auf ${base}`,
  sumLines: "Summe Positionen", totalNet: "Gesamt netto", vatAccounting: "USt in Buchungswährung", totalGross: "Gesamt brutto",
  paid: "Bereits gezahlt", rounding: "Rundung", due: "Zahlbetrag",
  paymentMeans: "Zahlungsart", remittance: "Verwendungszweck", dueOn: "Fällig am", code: (c: string) => `Code ${c}`,
  accountName: "Kontoinhaber", card: "Karte", cardHolder: "Karteninhaber", mandate: "Mandatsreferenz", creditorId: "Gläubiger-ID",
  debited: "Belastetes Konto", payee: "Zahlungsempfänger", identifier: "Kennung", registration: "Registernummer",
  thirdParty: "Zahlung durch Dritte", payment: "Zahlung",
  document: "Dokument", broken: "Anlage beschädigt, kann nicht geöffnet werden", open: "Öffnen", save: "Speichern", attachmentName: "anlage", embedded: "Eingebettet · Download in der lokalen Version",
  legal: "Steuer & Rechtliches", sellerVat: "USt-IdNr. Verkäufer", sellerTax: "Steuernummer Verkäufer", register: "Handelsregister",
  sellerId: "Kennung Verkäufer", sellerAddr: "Elektr. Adresse Verkäufer", buyerVat: "USt-IdNr. Käufer", buyerId: "Kennung Käufer",
  buyerReg: "Registernummer Käufer", buyerAddr: "Elektr. Adresse Käufer", taxRep: "Steuervertreter",
  embeddedFile: (kb: number) => `[eingebettete Datei, ${kb} KB]`, scheme: (s: string) => `Schema ${s}`,
  loading: (done: string, all: string) => `Positionen werden geladen … ${done} von ${all}`,
  extra: "Weitere Angaben aus der Datei",
  extraNewer: "Diese Angaben kann die eingebaute Darstellung noch keinem Feld zuordnen, meist neue Felder dieser Version.",
  extraOther: "Angaben aus der Datei, die nicht zur Norm EN 16931 gehören und deshalb oben nicht vorkommen.",
  showExtra: (n: number) => `${n} Angabe${n === 1 ? "" : "n"} anzeigen`,
  newerHead: (v: string) => `${v} wird noch nicht vollständig dargestellt. `,
  newerBody: (v: string) => `Dieser Viewer kennt bisher die Felder bis XRechnung ${v}. Angaben, die es dort schon gab, erscheinen wie gewohnt. `,
  newerRest: "Alles andere aus der Datei steht unten unter „Weitere Angaben aus der Datei“.",
  invoiceOfType: (t: string) => `Rechnung (Typ ${t})`, no: (n: string) => `Nr. ${n}`, preview: "Vorschau",
  positions: (n: number) => `${n} Position${n === 1 ? "" : "en"}`, dueWhen: (d: string) => `fällig am ${d}`,
  fromParty: "Von", toParty: "An", deliverTo: "Lieferung an", details: "Details",
  issueDate: "Rechnungsdatum", servicePeriod: "Leistungszeitraum", deliveryDate: "Lieferdatum", taxPoint: "Steuerzeitpunkt",
  buyerRef: "Käuferreferenz / Leitweg-ID", order: "Bestellnummer", salesOrder: "Auftragsnummer", project: "Projekt",
  contract: "Vertrag", despatch: "Lieferschein", receiving: "Wareneingang", tender: "Vergabe / Los",
  precedingRef: "Bezug auf Rechnung", dated: " vom ", lines: "Positionen", attachments: "Anlagen", notes: "Hinweise", all: "Alle Angaben (BT/BG)",
  footnote: "Dargestellt aus den Rechnungsdaten. Keine Prüfung auf Gültigkeit (Schematron).",
  emptyTitle: "E-Rechnung anzeigen", emptyText: "XRechnung hierher ziehen oder Datei auswählen.", choose: "Datei auswählen",
  emptySmall: "UBL & UN/CEFACT CII · alles bleibt lokal in deinem Browser",
  failed: (m: string) => `Konnte nicht angezeigt werden: ${m}`,
  // Code lists -> display text
  types: { 380: "Rechnung", 381: "Gutschrift", 384: "Korrekturrechnung", 389: "Gutschrift (Selbstfakturierung)", 326: "Teilrechnung",
    386: "Vorauszahlungsrechnung", 261: "Selbstfakturierte Gutschrift", 262: "Gutschrift", 875: "Abschlagsrechnung (Bau)",
    876: "Teilschlussrechnung (Bau)", 877: "Schlussrechnung (Bau)", 383: "Belastungsanzeige", 751: "Rechnungsinformation" } as Record<string, string>,
  means: { 1: "Nicht festgelegt", 10: "Barzahlung", 20: "Scheck", 30: "Überweisung", 31: "Überweisung", 42: "Zahlung auf Bankkonto",
    48: "Kartenzahlung", 49: "Lastschrift", 54: "Kreditkarte", 55: "Debitkarte", 57: "Dauerauftrag", 58: "SEPA-Überweisung",
    59: "SEPA-Lastschrift", 68: "Online-Zahlungsdienst", 97: "Verrechnung", ZZZ: "Sonstige" } as Record<string, string>,
  vatcat: { S: "", Z: "Nullsatz", E: "steuerbefreit", AE: "Reverse Charge", K: "innergem. Lieferung", G: "Ausfuhr", O: "nicht steuerbar", L: "IGIC", M: "IPSI" } as Record<string, string>,
  units: { XPP: "Stk.", C62: "Stk.", H87: "Stk.", EA: "Stk.", DAY: "Tag(e)", HUR: "Std.", MIN: "Min.", WEE: "Woche(n)", MON: "Monat(e)",
    ANN: "Jahr(e)", KGM: "kg", GRM: "g", TNE: "t", MTR: "m", KMT: "km", MTK: "m²", MTQ: "m³", LTR: "l", KWH: "kWh", KWT: "kW", MWH: "MWh",
    LS: "pauschal", SET: "Set", PR: "Paar", P1: "%", E48: "Leistungseinheit", MTS: "m/s", MRW: "Meter-Woche", HWE: "Std.-Woche", MKW: "m³/Woche" } as Record<string, string>,
  noteSubj: { AAI: "Allgemein", ADU: "Hinweis", AAB: "Zahlung", AAC: "Wichtig", SUR: "Anmerkung Lieferant", REG: "Regulatorisch",
    ABL: "Rechtlich", TXD: "Steuer", CUS: "Zoll", PMT: "Zahlung", PMD: "Zahlung", AAK: "Preis", ACY: "Unternehmen" } as Record<string, string>,
  groups: { PROCESS_CONTROL: "Prozesssteuerung", INVOICE_NOTE: "Bemerkung", PRECEDING_INVOICE_REFERENCE: "Vorausgegangene Rechnung",
    SELLER: "Verkäufer", SELLER_POSTAL_ADDRESS: "Anschrift", SELLER_CONTACT: "Kontakt", BUYER: "Käufer", BUYER_POSTAL_ADDRESS: "Anschrift",
    BUYER_CONTACT: "Kontakt", PAYEE: "Zahlungsempfänger", SELLER_TAX_REPRESENTATIVE_PARTY: "Steuervertreter",
    SELLER_TAX_REPRESENTATIVE_POSTAL_ADDRESS: "Anschrift", DELIVERY_INFORMATION: "Lieferung", INVOICING_PERIOD: "Abrechnungszeitraum",
    DELIVER_TO_ADDRESS: "Lieferanschrift", PAYMENT_INSTRUCTIONS: "Zahlungsinformationen", CREDIT_TRANSFER: "Überweisung",
    PAYMENT_CARD_INFORMATION: "Karte", DIRECT_DEBIT: "Lastschrift", DOCUMENT_LEVEL_ALLOWANCES: "Nachlass", DOCUMENT_LEVEL_CHARGES: "Zuschlag",
    DOCUMENT_TOTALS: "Gesamtbeträge", VAT_BREAKDOWN: "Umsatzsteuer", ADDITIONAL_SUPPORTING_DOCUMENTS: "Anlage", INVOICE_LINE: "Position",
    SUB_INVOICE_LINE: "Unterposition", INVOICE_LINE_PERIOD: "Leistungszeitraum", INVOICE_LINE_ALLOWANCES: "Nachlass",
    INVOICE_LINE_CHARGES: "Zuschlag", PRICE_DETAILS: "Preis", LINE_VAT_INFORMATION: "Umsatzsteuer", ITEM_INFORMATION: "Artikel",
    ITEM_ATTRIBUTES: "Eigenschaft", THIRD_PARTY_PAYMENT: "Zahlung Dritter" } as Record<string, string>,
};
type Texts = typeof de;

const en: Texts = {
  locale: "en-GB", lang: "en", other: "DE", otherTitle: "Auf Deutsch umschalten",
  theme: { light: "Light mode", dark: "Dark mode" },
  print: "Print", openFile: "Open file", title: "E-Invoice", appTitle: "XRechnung Viewer",
  notXml: "The file is not valid XML.",
  unknownFormat: (root: string) => `Unknown format <${root}>. Supported are UBL Invoice, UBL CreditNote and UN/CEFACT CII.`,
  copied: "Copied ✓", copyFailed: "Not possible", copy: "Copy",
  from: (d: string) => `from ${d}`, until: (d: string) => `until ${d}`,
  allowance: "Allowance", charge: "Charge",
  artNo: "Item no.", buyerArtNo: "Buyer item no.", gtin: "GTIN/ID", classification: "Classification", origin: "Origin",
  period: "Period", orderLine: "Order line", object: "Object", accounting: "Accounting ref.",
  pos: "No.", item: "Description", qty: "Quantity", unitPrice: "Unit price", vat: "VAT", amount: "Amount",
  per: (q: string) => `per ${q}`,
  ofBase: (p: string, base: string) => `${p} of ${base}`, onBase: (base: string) => `on ${base}`,
  sumLines: "Sum of lines", totalNet: "Total net", vatAccounting: "VAT in accounting currency", totalGross: "Total gross",
  paid: "Already paid", rounding: "Rounding", due: "Amount due",
  paymentMeans: "Payment method", remittance: "Payment reference", dueOn: "Due date", code: (c: string) => `Code ${c}`,
  accountName: "Account holder", card: "Card", cardHolder: "Card holder", mandate: "Mandate reference", creditorId: "Creditor ID",
  debited: "Debited account", payee: "Payee", identifier: "Identifier", registration: "Registration no.",
  thirdParty: "Third-party payment", payment: "Payment",
  document: "Document", broken: "Attachment damaged, cannot be opened", open: "Open", save: "Save", attachmentName: "attachment", embedded: "Embedded · download in the local version",
  legal: "Tax & legal", sellerVat: "Seller VAT ID", sellerTax: "Seller tax no.", register: "Commercial register",
  sellerId: "Seller identifier", sellerAddr: "Seller electronic address", buyerVat: "Buyer VAT ID", buyerId: "Buyer identifier",
  buyerReg: "Buyer registration no.", buyerAddr: "Buyer electronic address", taxRep: "Tax representative",
  embeddedFile: (kb: number) => `[embedded file, ${kb} KB]`, scheme: (s: string) => `Scheme ${s}`,
  loading: (done: string, all: string) => `Loading lines … ${done} of ${all}`,
  extra: "Further data from the file",
  extraNewer: "The built-in view cannot map these values to a field yet, mostly new fields of this version.",
  extraOther: "Data from the file that is not part of the EN 16931 standard and therefore not shown above.",
  showExtra: (n: number) => `Show ${n} value${n === 1 ? "" : "s"}`,
  newerHead: (v: string) => `${v} is not fully displayed yet. `,
  newerBody: (v: string) => `This viewer knows the fields up to XRechnung ${v}. Values that existed there are shown as usual. `,
  newerRest: "Everything else from the file is listed below under “Further data from the file”.",
  invoiceOfType: (t: string) => `Invoice (type ${t})`, no: (n: string) => `No. ${n}`, preview: "Preview",
  positions: (n: number) => `${n} line${n === 1 ? "" : "s"}`, dueWhen: (d: string) => `due ${d}`,
  fromParty: "From", toParty: "To", deliverTo: "Deliver to", details: "Details",
  issueDate: "Invoice date", servicePeriod: "Service period", deliveryDate: "Delivery date", taxPoint: "Tax point date",
  buyerRef: "Buyer reference / Leitweg-ID", order: "Purchase order", salesOrder: "Sales order", project: "Project",
  contract: "Contract", despatch: "Despatch advice", receiving: "Receiving advice", tender: "Tender / lot",
  precedingRef: "Preceding invoice", dated: " of ", lines: "Lines", attachments: "Attachments", notes: "Notes", all: "All data (BT/BG)",
  footnote: "Rendered from the invoice data. No validity check (Schematron).",
  emptyTitle: "View e-invoice", emptyText: "Drop an XRechnung here or choose a file.", choose: "Choose file",
  emptySmall: "UBL & UN/CEFACT CII · everything stays local in your browser",
  failed: (m: string) => `Could not be displayed: ${m}`,
  types: { 380: "Invoice", 381: "Credit note", 384: "Corrected invoice", 389: "Self-billed invoice", 326: "Partial invoice",
    386: "Prepayment invoice", 261: "Self-billed credit note", 262: "Credit note", 875: "Partial construction invoice",
    876: "Partial final construction invoice", 877: "Final construction invoice", 383: "Debit note", 751: "Invoice information" },
  means: { 1: "Not defined", 10: "Cash", 20: "Cheque", 30: "Credit transfer", 31: "Credit transfer", 42: "Payment to bank account",
    48: "Card payment", 49: "Direct debit", 54: "Credit card", 55: "Debit card", 57: "Standing order", 58: "SEPA credit transfer",
    59: "SEPA direct debit", 68: "Online payment service", 97: "Clearing", ZZZ: "Other" },
  vatcat: { S: "", Z: "zero rated", E: "exempt", AE: "reverse charge", K: "intra-EU supply", G: "export", O: "not subject to VAT", L: "IGIC", M: "IPSI" },
  units: { XPP: "pcs", C62: "pcs", H87: "pcs", EA: "pcs", DAY: "day(s)", HUR: "h", MIN: "min", WEE: "week(s)", MON: "month(s)",
    ANN: "year(s)", KGM: "kg", GRM: "g", TNE: "t", MTR: "m", KMT: "km", MTK: "m²", MTQ: "m³", LTR: "l", KWH: "kWh", KWT: "kW", MWH: "MWh",
    LS: "lump sum", SET: "set", PR: "pair", P1: "%", E48: "service unit", MTS: "m/s", MRW: "metre-week", HWE: "hour-week", MKW: "m³/week" },
  noteSubj: { AAI: "General", ADU: "Note", AAB: "Payment", AAC: "Important", SUR: "Supplier remark", REG: "Regulatory",
    ABL: "Legal", TXD: "Tax", CUS: "Customs", PMT: "Payment", PMD: "Payment", AAK: "Price", ACY: "Company" },
  groups: { PROCESS_CONTROL: "Process control", INVOICE_NOTE: "Note", PRECEDING_INVOICE_REFERENCE: "Preceding invoice",
    SELLER: "Seller", SELLER_POSTAL_ADDRESS: "Address", SELLER_CONTACT: "Contact", BUYER: "Buyer", BUYER_POSTAL_ADDRESS: "Address",
    BUYER_CONTACT: "Contact", PAYEE: "Payee", SELLER_TAX_REPRESENTATIVE_PARTY: "Tax representative",
    SELLER_TAX_REPRESENTATIVE_POSTAL_ADDRESS: "Address", DELIVERY_INFORMATION: "Delivery", INVOICING_PERIOD: "Invoicing period",
    DELIVER_TO_ADDRESS: "Delivery address", PAYMENT_INSTRUCTIONS: "Payment instructions", CREDIT_TRANSFER: "Credit transfer",
    PAYMENT_CARD_INFORMATION: "Card", DIRECT_DEBIT: "Direct debit", DOCUMENT_LEVEL_ALLOWANCES: "Allowance", DOCUMENT_LEVEL_CHARGES: "Charge",
    DOCUMENT_TOTALS: "Document totals", VAT_BREAKDOWN: "VAT breakdown", ADDITIONAL_SUPPORTING_DOCUMENTS: "Attachment", INVOICE_LINE: "Line",
    SUB_INVOICE_LINE: "Sub-line", INVOICE_LINE_PERIOD: "Line period", INVOICE_LINE_ALLOWANCES: "Allowance",
    INVOICE_LINE_CHARGES: "Charge", PRICE_DETAILS: "Price", LINE_VAT_INFORMATION: "VAT", ITEM_INFORMATION: "Item",
    ITEM_ATTRIBUTES: "Attribute", THIRD_PARTY_PAYMENT: "Third-party payment" },
};

// Settings survive reloads where storage is allowed (file:// and sandboxed frames may refuse it)
const stored = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const store = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* not persisted */ } };

let t: Texts = (stored("lang") ?? navigator.language).startsWith("de") ? de : en;
let LABELS = labels(t.lang);

// ---------- UBL/CII -> XRechnung data model (own parsers in src/xr, checked against the KoSIT stylesheets) ----------
interface Model { inv: Element; syntax: Syntax; src: Document }

function toModel(xml: string): Model {
  const src = new DOMParser().parseFromString(xml, "application/xml");
  if (src.querySelector("parsererror")) throw new Error(t.notXml);
  const r = toXr(src);
  if (!r) throw new Error(t.unknownFormat(src.documentElement.nodeName));
  return { inv: r.model.documentElement, syntax: r.syntax, src };
}

// ---------- Helpers ----------
type MaybeElement = Element | null | undefined;
const kids = (el: MaybeElement, name: string): Element[] => el ? [...el.children].filter(c => c.localName === name) : [];
const one = (el: MaybeElement, path: string): Element | undefined =>
  path.split("/").reduce<Element | undefined>((e, n) => e && kids(e, n)[0], el ?? undefined);
const val = (el: MaybeElement, path: string): string => (one(el, path)?.textContent || "").trim();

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

let CUR = "EUR";
const formats = new Map<string, Intl.NumberFormat>(); // reuse number formats: creating them is expensive
const format = (key: string, opts: Intl.NumberFormatOptions) =>
  formats.get(t.locale + key) ?? formats.set(t.locale + key, new Intl.NumberFormat(t.locale, opts)).get(t.locale + key)!;
function money(v: string, cur = CUR): string {
  if (v === "") return "";
  const n = Number(v), dec = Math.max(2, (v.split(".")[1] || "").length);
  try { return format(`${cur} ${dec}`, { style: "currency", currency: cur, minimumFractionDigits: 2, maximumFractionDigits: dec }).format(n); }
  catch { return num(v) + " " + cur; }
}
const num = (v: string) => v === "" ? "" : format("num", { maximumFractionDigits: 6 }).format(Number(v));
const pct = (v: string) => v === "" ? "" : num(v) + " %";
function date(v: string): string {
  if (!v) return "";
  if (v.includes(";")) return [...new Set(v.split(";").filter(Boolean))].map(date).join(", "); // CII may carry several BT-7/BT-9 values
  const m = v.match(/^(\d{4})-?(\d{2})-?(\d{2})/);
  return !m ? v : t === de ? `${m[3]}.${m[2]}.${m[1]}` : `${m[1]}-${m[2]}-${m[3]}`; // English: ISO, unambiguous
}
const range = (a: string, b: string) => a && b ? `${date(a)} – ${date(b)}` : a ? t.from(date(a)) : b ? t.until(date(b)) : "";
const regionNames = new Map<string, Intl.DisplayNames | undefined>();
const country = (c: string) => {
  if (!regionNames.has(t.lang)) try { regionNames.set(t.lang, new Intl.DisplayNames([t.lang], { type: "region" })); } catch { regionNames.set(t.lang, undefined); }
  try { return regionNames.get(t.lang)?.of(c) || c; } catch { return c; } // older browsers: show the code
};
const iban = (v: string) => /^[A-Z]{2}\d{2}[A-Z0-9]{8,}$/.test(v.replace(/\s/g, "")) ? v.replace(/\s/g, "").replace(/(.{4})/g, "$1 ").trim() : v;
const unit = (c: string) => t.units[c] || c;

async function copy(text: string, btn: HTMLElement) {
  try { await navigator.clipboard.writeText(text); btn.textContent = t.copied; }
  catch { btn.textContent = t.copyFailed; }
  setTimeout(() => (btn.textContent = t.copy), 1500);
}
const copyBtn = (text: string) => h("button", { class: "copy", type: "button", onclick: e => copy(text, e.currentTarget as HTMLElement) }, t.copy);

// ---------- Building blocks ----------
function address(el: MaybeElement, p: string): string[] {
  if (!el) return [];
  const city = [val(el, p + "post_code"), val(el, p + "city")].filter(Boolean).join(" ");
  const cc = val(el, p + "country_code");
  return [val(el, p + "address_line_1"), val(el, p + "address_line_2"), val(el, p + "address_line_3"), city,
    val(el, p + "country_subdivision"), cc && cc !== "DE" ? country(cc) : ""].filter(Boolean);
}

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
        file && !url && h("small", null, t.broken),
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
// appear quickly and the page stays responsive. Printing is enabled once all lines are there.
const FIRST_LINES = 200, BATCH_LINES = 1000;
function linesTable(lines: Element[]): Child {
  const tbody = h("tbody", null, lines.slice(0, FIRST_LINES).flatMap(l => lineRows(l)));
  const table = h("div", { class: "table-wrap" }, h("table", { class: "lines" },
    h("thead", null, h("tr", null, h("th", null, t.pos), h("th", null, t.item), h("th", { class: "r" }, t.qty),
      h("th", { class: "r" }, t.unitPrice), h("th", { class: "r" }, t.vat), h("th", { class: "r" }, t.amount))),
    tbody));
  if (lines.length <= FIRST_LINES) return table;
  const progress = h("p", { class: "hint", role: "status" });
  const print = byId<HTMLButtonElement>("print");
  let done = FIRST_LINES;
  const report = () => { progress.textContent = t.loading(num(String(done)), num(String(lines.length))); };
  const step = () => {
    if (!tbody.isConnected) return; // another file was opened meanwhile
    tbody.append(...lines.slice(done, done += BATCH_LINES).flatMap(l => lineRows(l)));
    if (done < lines.length) { report(); setTimeout(step); } else { progress.remove(); print.disabled = false; }
  };
  report();
  print.disabled = true;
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
  CUR = val(inv, "Invoice_currency_code") || "EUR";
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
const main = byId<HTMLElement>("main"), input = byId<HTMLInputElement>("file"), print = byId<HTMLButtonElement>("print");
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
  print.disabled = false; // in case a previous file was still loading
  try {
    const text = await file.text();
    if (id !== loading) return; // a newer file was opened while this one was being read
    current = toModel(text);
    showModel(current);
    print.hidden = IS_ARTIFACT;
    window.scrollTo(0, 0);
  } catch (e) {
    if (id !== loading) return;
    console.error(e);
    current = null;
    print.hidden = true;
    empty(t.failed(e instanceof Error ? e.message : String(e)));
  }
}

function applyLang() {
  document.documentElement.lang = t.lang;
  print.title = t.print; print.setAttribute("aria-label", t.print);
  byId("open").title = t.openFile; byId("open").setAttribute("aria-label", t.openFile);
  byId("lang-code").textContent = t.other; langBtn.title = t.otherTitle; langBtn.lang = t.other.toLowerCase();
  applyTheme();
  if (current) showModel(current); else { document.title = t.appTitle; if (!main.querySelector(".error")) empty(); }
}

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
langBtn.onclick = () => { t = t === de ? en : de; LABELS = labels(t.lang); store("lang", t.lang); applyLang(); };
byId("open").onclick = () => input.click();
print.onclick = () => window.print();
input.onchange = () => { if (input.files?.[0]) show(input.files[0]); input.value = ""; };
addEventListener("dragover", e => { e.preventDefault(); document.body.classList.add("over"); });
addEventListener("dragleave", e => { if (!e.relatedTarget) document.body.classList.remove("over"); });
addEventListener("drop", e => { e.preventDefault(); document.body.classList.remove("over"); if (e.dataTransfer?.files[0]) show(e.dataTransfer.files[0]); });
applyLang();
