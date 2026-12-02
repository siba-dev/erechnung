// Texts (German / English) and formatting shared by the screen view (viewer.ts) and the PDF export (pdf/).
// Language and currency are module state: setLang() / setCurrency() switch them for both.

// ---------- Texts ----------
export const de = {
  locale: "de-DE", lang: "de", other: "EN", otherTitle: "Switch to English",
  theme: { light: "Helles Design", dark: "Dunkles Design" }, // label of the theme it switches to
  openFile: "Datei öffnen", title: "E-Rechnung", appTitle: "XRechnung Viewer",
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
  // PDF export
  pdf: "PDF", pdfTitle: "Als PDF speichern", pdfVisual: "PDF", pdfVisualHint: "Lesbare Rechnung",
  pdfZugferd: "ZUGFeRD-PDF", pdfZugferdHint: "Mit eingebetteter XML (PDF/A-3)", pdfZugferdUbl: "Nur für CII-Rechnungen möglich",
  pdfBusy: "PDF wird erstellt …", pdfFailed: (m: string) => `PDF konnte nicht erstellt werden: ${m}`,
  pdfMissing: (chars: string) => `Das PDF kann einige Zeichen dieser Rechnung nicht darstellen: ${chars}. Sie erscheinen dort als „?“.`,
  page: (i: number, n: number) => `Seite ${i} von ${n}`, pdfEmbedded: "im PDF eingebettet",
  pdfXmlNote: (name: string) => `Die Rechnungsdaten sind als ${name} in dieses PDF eingebettet (ZUGFeRD, Profil XRECHNUNG).`,
  pdfCreated: "Erstellt mit dem XRechnung Viewer.",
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
export type Texts = typeof de;

export const en: Texts = {
  locale: "en-GB", lang: "en", other: "DE", otherTitle: "Auf Deutsch umschalten",
  theme: { light: "Light mode", dark: "Dark mode" },
  openFile: "Open file", title: "E-Invoice", appTitle: "XRechnung Viewer",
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
  pdf: "PDF", pdfTitle: "Save as PDF", pdfVisual: "PDF", pdfVisualHint: "Readable invoice",
  pdfZugferd: "ZUGFeRD PDF", pdfZugferdHint: "With embedded XML (PDF/A-3)", pdfZugferdUbl: "Only possible for CII invoices",
  pdfBusy: "Creating PDF …", pdfFailed: (m: string) => `PDF could not be created: ${m}`,
  pdfMissing: (chars: string) => `The PDF cannot show some characters of this invoice: ${chars}. They appear there as “?”.`,
  page: (i: number, n: number) => `Page ${i} of ${n}`, pdfEmbedded: "embedded in the PDF",
  pdfXmlNote: (name: string) => `The invoice data is embedded in this PDF as ${name} (ZUGFeRD, profile XRECHNUNG).`,
  pdfCreated: "Created with the XRechnung Viewer.",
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

/** Current texts; switch with setLang(). */
export let t: Texts = de;
export const setLang = (lang: string) => { t = lang.startsWith("de") ? de : en; };

// ---------- Model access ----------
export type MaybeElement = Element | null | undefined;
export const kids = (el: MaybeElement, name: string): Element[] => el ? Array.from(el.children).filter(c => c.localName === name) : [];
export const one = (el: MaybeElement, path: string): Element | undefined =>
  path.split("/").reduce<Element | undefined>((e, n) => e && kids(e, n)[0], el ?? undefined);
export const val = (el: MaybeElement, path: string): string => (one(el, path)?.textContent || "").trim();

// ---------- Formatting ----------
export let CUR = "EUR";
export const setCurrency = (c: string) => { CUR = c; };
const formats = new Map<string, Intl.NumberFormat>(); // reuse number formats: creating them is expensive
const format = (key: string, opts: Intl.NumberFormatOptions) =>
  formats.get(t.locale + key) ?? formats.set(t.locale + key, new Intl.NumberFormat(t.locale, opts)).get(t.locale + key)!;
export function money(v: string, cur = CUR): string {
  if (v === "") return "";
  const n = Number(v), dec = Math.max(2, (v.split(".")[1] || "").length);
  try { return format(`${cur} ${dec}`, { style: "currency", currency: cur, minimumFractionDigits: 2, maximumFractionDigits: dec }).format(n); }
  catch { return num(v) + " " + cur; }
}
export const num = (v: string) => v === "" ? "" : format("num", { maximumFractionDigits: 6 }).format(Number(v));
export const pct = (v: string) => v === "" ? "" : num(v) + " %";
export function date(v: string): string {
  if (!v) return "";
  if (v.includes(";")) return [...new Set(v.split(";").filter(Boolean))].map(date).join(", "); // CII may carry several BT-7/BT-9 values
  const m = v.match(/^(\d{4})-?(\d{2})-?(\d{2})/);
  return !m ? v : t === de ? `${m[3]}.${m[2]}.${m[1]}` : `${m[1]}-${m[2]}-${m[3]}`; // English: ISO, unambiguous
}
export const range = (a: string, b: string) => a && b ? `${date(a)} – ${date(b)}` : a ? t.from(date(a)) : b ? t.until(date(b)) : "";
const regionNames = new Map<string, Intl.DisplayNames | undefined>();
export const country = (c: string) => {
  if (!regionNames.has(t.lang)) try { regionNames.set(t.lang, new Intl.DisplayNames([t.lang], { type: "region" })); } catch { regionNames.set(t.lang, undefined); }
  try { return regionNames.get(t.lang)?.of(c) || c; } catch { return c; } // older browsers: show the code
};
export const iban = (v: string) => /^[A-Z]{2}\d{2}[A-Z0-9]{8,}$/.test(v.replace(/\s/g, "")) ? v.replace(/\s/g, "").replace(/(.{4})/g, "$1 ").trim() : v;
export const unit = (c: string) => t.units[c] || c;

/** Postal address as display lines; the country is only named when it is not Germany. */
export function address(el: MaybeElement, p: string): string[] {
  if (!el) return [];
  const city = [val(el, p + "post_code"), val(el, p + "city")].filter(Boolean).join(" ");
  const cc = val(el, p + "country_code");
  return [val(el, p + "address_line_1"), val(el, p + "address_line_2"), val(el, p + "address_line_3"), city,
    val(el, p + "country_subdivision"), cc && cc !== "DE" ? country(cc) : ""].filter(Boolean);
}
