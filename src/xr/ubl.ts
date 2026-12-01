// UBL 2.1 Invoice/CreditNote -> XRechnung data model.
// Mapping follows the KoSIT stylesheets ubl-invoice-xr.xsl / ubl-creditnote-xr.xsl (XRechnung 3.0.2).
import { attr, Builder, followingIs, followingSiblings, precedingIs, q, sibling, str } from "./dom.ts";

const isFifty = (v: string) => v.trim() !== "" && Number(v) === 50; // KoSIT compares numerically here: DocumentTypeCode = 50

export function ublToXr(root: Element, impl: DOMImplementation): Document {
  const b = new Builder(impl), x = b.root;
  const credit = root.localName === "CreditNote";
  const LINE = credit ? "cac:CreditNoteLine" : "cac:InvoiceLine";
  const SUB = credit ? "cac:SubCreditNoteLine" : "cac:SubInvoiceLine";
  const QTY = credit ? "cbc:CreditedQuantity" : "cbc:InvoicedQuantity";

  b.bt(x, q(root, "cbc:ID"), "Invoice_number", "BT-1", "id");
  b.bt(x, q(root, "cbc:IssueDate"), "Invoice_issue_date", "BT-2", "date");
  b.bt(x, q(root, credit ? "cbc:CreditNoteTypeCode" : "cbc:InvoiceTypeCode"), "Invoice_type_code", "BT-3");
  b.bt(x, q(root, "cbc:DocumentCurrencyCode"), "Invoice_currency_code", "BT-5");
  b.bt(x, q(root, "cbc:TaxCurrencyCode"), "VAT_accounting_currency_code", "BT-6");
  b.bt(x, q(root, "cbc:TaxPointDate"), "Value_added_tax_point_date", "BT-7", "date");
  b.bt(x, q(root, "cac:InvoicePeriod/cbc:DescriptionCode"), "Value_added_tax_point_date_code", "BT-8");
  b.bt(x, q(root, credit ? "cac:PaymentMeans/cbc:PaymentDueDate" : "cbc:DueDate"), "Payment_due_date", "BT-9", "date");
  b.bt(x, q(root, "cbc:BuyerReference"), "Buyer_reference", "BT-10");
  b.bt(x, credit ? q(root, "cac:AdditionalDocumentReference/cbc:ID").filter(e => sibling(e, "cbc:DocumentTypeCode", isFifty, false))
    : q(root, "cac:ProjectReference/cbc:ID"), "Project_reference", "BT-11");
  b.bt(x, q(root, "cac:ContractDocumentReference/cbc:ID"), "Contract_reference", "BT-12");
  b.bt(x, q(root, "cac:OrderReference/cbc:ID"), "Purchase_order_reference", "BT-13");
  b.bt(x, q(root, "cac:OrderReference/cbc:SalesOrderID"), "Sales_order_reference", "BT-14");
  b.bt(x, q(root, "cac:ReceiptDocumentReference/cbc:ID"), "Receiving_advice_reference", "BT-15");
  b.bt(x, q(root, "cac:DespatchDocumentReference/cbc:ID"), "Despatch_advice_reference", "BT-16");
  b.bt(x, q(root, "cac:OriginatorDocumentReference/cbc:ID"), "Tender_or_lot_reference", "BT-17");
  b.bt(x, q(root, "cac:AdditionalDocumentReference/cbc:ID").filter(e => followingIs(e, "cbc:DocumentTypeCode", "130")),
    "Invoiced_object_identifier", "BT-18", "id");
  b.bt(x, q(root, "cbc:AccountingCost"), "Buyer_accounting_reference", "BT-19");
  b.bt(x, q(root, "cac:PaymentTerms/cbc:Note"), "Payment_terms", "BT-20");

  // BG-1: a note of three capital letters followed by another note is that note's subject code.
  const notes = q(root, "cbc:Note");
  const groups = new Map<number, Element[]>();
  notes.forEach((n, i) => {
    const key = i < notes.length - 1 && /^[A-Z]{3}$/.test(str(n)) ? i + 1 : i;
    groups.set(key, [...(groups.get(key) ?? []), n]);
  });
  for (const g of groups.values()) {
    const note = b.el(x, "INVOICE_NOTE", "BG-1");
    if (g.length > 1) b.el(note, "Invoice_note_subject_code", "BT-21", str(g[0]));
    b.el(note, "Invoice_note", "BT-22", str(g[g.length - 1]));
  }

  const pc = b.el(x, "PROCESS_CONTROL", "BG-2");
  const profile = q(root, "cbc:ProfileID");
  if (profile.length) b.el(pc, "Business_process_type", "BT-23", profile.map(str).join(" "));
  b.el(pc, "Specification_identifier", "BT-24", q(root, "cbc:CustomizationID").map(str).join(" "));

  for (const r of q(root, "cac:BillingReference/cac:InvoiceDocumentReference")) b.bg(x, "PRECEDING_INVOICE_REFERENCE", "BG-3", g => {
    b.bt(g, q(r, "cbc:ID"), "Preceding_Invoice_reference", "BT-25");
    b.bt(g, q(r, "cbc:IssueDate"), "Preceding_Invoice_issue_date", "BT-26", "date");
  });

  const address = (parent: Element, a: Element, name: string, id: string, p: string, ids: string[]) => b.bg(parent, name, id, g => {
    b.bt(g, q(a, "cbc:StreetName"), p + "address_line_1", ids[0]);
    b.bt(g, q(a, "cbc:AdditionalStreetName"), p + "address_line_2", ids[1]);
    b.bt(g, q(a, "cac:AddressLine/cbc:Line"), p + "address_line_3", ids[2]);
    b.bt(g, q(a, "cbc:CityName"), p + "city", ids[3]);
    b.bt(g, q(a, "cbc:PostalZone"), p + "post_code", ids[4]);
    b.bt(g, q(a, "cbc:CountrySubentity"), p + "country_subdivision", ids[5]);
    b.bt(g, q(a, "cac:Country/cbc:IdentificationCode"), p + "country_code", ids[6]);
  });
  const contact = (parent: Element, c: Element, name: string, id: string, p: string, ids: string[]) => b.bg(parent, name, id, g => {
    b.bt(g, q(c, "cbc:Name"), p + "contact_point", ids[0]);
    b.bt(g, q(c, "cbc:Telephone"), p + "contact_telephone_number", ids[1]);
    b.bt(g, q(c, "cbc:ElectronicMail"), p + "contact_email_address", ids[2]);
  });
  // CompanyID[following-sibling::cac:TaxScheme/cbc:ID = 'VAT'] or != 'VAT'
  const taxIds = (party: Element[], vat: boolean) => q(party, "cac:PartyTaxScheme/cbc:CompanyID")
    .filter(e => taxSchemeIds(e).some(i => (i === "VAT") === vat));

  for (const s of q(root, "cac:AccountingSupplierParty")) b.bg(x, "SELLER", "BG-4", g => {
    const p = q(s, "cac:Party");
    b.bt(g, q(p, "cac:PartyLegalEntity/cbc:RegistrationName"), "Seller_name", "BT-27");
    b.bt(g, q(p, "cac:PartyName/cbc:Name"), "Seller_trading_name", "BT-28");
    b.bt(g, q(p, "cac:PartyIdentification/cbc:ID").filter(e => e.getAttribute("schemeID") !== "SEPA"), "Seller_identifier", "BT-29", "id");
    b.bt(g, q(p, "cac:PartyLegalEntity/cbc:CompanyID"), "Seller_legal_registration_identifier", "BT-30", "id");
    b.bt(g, taxIds(p, true), "Seller_VAT_identifier", "BT-31", "id");
    b.bt(g, taxIds(p, false), "Seller_tax_registration_identifier", "BT-32", "id");
    b.bt(g, q(p, "cac:PartyLegalEntity/cbc:CompanyLegalForm"), "Seller_additional_legal_information", "BT-33");
    b.bt(g, q(p, "cbc:EndpointID"), "Seller_electronic_address", "BT-34", "id");
    for (const a of q(p, "cac:PostalAddress")) address(g, a, "SELLER_POSTAL_ADDRESS", "BG-5", "Seller_", ["BT-35", "BT-36", "BT-162", "BT-37", "BT-38", "BT-39", "BT-40"]);
    for (const c of q(p, "cac:Contact")) contact(g, c, "SELLER_CONTACT", "BG-6", "Seller_", ["BT-41", "BT-42", "BT-43"]);
  });

  for (const c of q(root, "cac:AccountingCustomerParty")) b.bg(x, "BUYER", "BG-7", g => {
    const p = q(c, "cac:Party");
    b.bt(g, q(p, "cac:PartyLegalEntity/cbc:RegistrationName"), "Buyer_name", "BT-44");
    b.bt(g, q(p, "cac:PartyName/cbc:Name"), "Buyer_trading_name", "BT-45");
    b.bt(g, q(p, "cac:PartyIdentification/cbc:ID"), "Buyer_identifier", "BT-46", "id");
    b.bt(g, q(p, "cac:PartyLegalEntity/cbc:CompanyID"), "Buyer_legal_registration_identifier", "BT-47", "id");
    b.bt(g, taxIds(p, true), "Buyer_VAT_identifier", "BT-48", "id");
    b.bt(g, q(p, "cbc:EndpointID"), "Buyer_electronic_address", "BT-49", "id");
    for (const a of q(p, "cac:PostalAddress")) address(g, a, "BUYER_POSTAL_ADDRESS", "BG-8", "Buyer_", ["BT-50", "BT-51", "BT-163", "BT-52", "BT-53", "BT-54", "BT-55"]);
    for (const k of q(p, "cac:Contact")) contact(g, k, "BUYER_CONTACT", "BG-9", "Buyer_", ["BT-56", "BT-57", "BT-58"]);
  });

  for (const p of q(root, "cac:PayeeParty")) b.bg(x, "PAYEE", "BG-10", g => {
    b.bt(g, q(p, "cac:PartyName/cbc:Name"), "Payee_name", "BT-59");
    b.bt(g, q(p, "cac:PartyIdentification/cbc:ID").filter(e => e.getAttribute("schemeID") !== "SEPA"), "Payee_identifier", "BT-60", "id");
    b.bt(g, q(p, "cac:PartyLegalEntity/cbc:CompanyID"), "Payee_legal_registration_identifier", "BT-61", "id");
  });

  for (const t of q(root, "cac:TaxRepresentativeParty")) b.bg(x, "SELLER_TAX_REPRESENTATIVE_PARTY", "BG-11", g => {
    b.bt(g, q(t, "cac:PartyName/cbc:Name"), "Seller_tax_representative_name", "BT-62");
    b.bt(g, taxIds([t], true), "Seller_tax_representative_VAT_identifier", "BT-63", "id");
    for (const a of q(t, "cac:PostalAddress")) address(g, a, "SELLER_TAX_REPRESENTATIVE_POSTAL_ADDRESS", "BG-12", "Tax_representative_",
      ["BT-64", "BT-65", "BT-164", "BT-66", "BT-67", "BT-68", "BT-69"]);
  });

  for (const d of q(root, "cac:Delivery")) b.bg(x, "DELIVERY_INFORMATION", "BG-13", g => {
    b.bt(g, q(d, "cac:DeliveryParty/cac:PartyName/cbc:Name"), "Deliver_to_party_name", "BT-70");
    b.bt(g, q(d, "cac:DeliveryLocation/cbc:ID"), "Deliver_to_location_identifier", "BT-71", "id");
    b.bt(g, q(d, "cbc:ActualDeliveryDate"), "Actual_delivery_date", "BT-72", "date");
    for (const a of q(d, "cac:DeliveryLocation/cac:Address")) address(g, a, "DELIVER_TO_ADDRESS", "BG-15", "Deliver_to_",
      ["BT-75", "BT-76", "BT-165", "BT-77", "BT-78", "BT-79", "BT-80"]);
  });

  for (const p of q(root, "cac:InvoicePeriod")) b.bg(x, "INVOICING_PERIOD", "BG-14", g => {
    b.bt(g, q(p, "cbc:StartDate"), "Invoicing_period_start_date", "BT-73", "date");
    b.bt(g, q(p, "cbc:EndDate"), "Invoicing_period_end_date", "BT-74", "date");
  });

  // BG-16: payment instructions grouped by payment means (PaymentMeansCode), in order of first occurrence.
  const means = new Map<string, Element[]>();
  for (const pm of q(root, "cac:PaymentMeans")) for (const code of new Set(q(pm, "cbc:PaymentMeansCode").map(str))) {
    means.set(code, [...(means.get(code) ?? []), pm]);
  }
  const sepa = [...q(root, "cac:PayeeParty/cac:PartyIdentification/cbc:ID"), ...q(root, "cac:AccountingSupplierParty/cac:Party/cac:PartyIdentification/cbc:ID")]
    .filter(e => e.getAttribute("schemeID") === "SEPA");
  for (const group of means.values()) {
    const pi = b.el(x, "PAYMENT_INSTRUCTIONS", "BG-16");
    const codes = q(group[0], "cbc:PaymentMeansCode");
    b.bt(pi, codes, "Payment_means_type_code", "BT-81");
    b.bt(pi, attr(codes, "name"), "Payment_means_text", "BT-82");
    const seen = new Set<string>();
    for (const id of q(group, "cbc:PaymentID")) {
      const texts = [...id.childNodes].filter(n => n.nodeType === 3).map(n => n.nodeValue ?? "");
      if (!texts.length || texts.every(t => seen.has(t))) continue; // grouped by text(): no text node, no entry
      texts.forEach(t => seen.add(t));
      b.bt(pi, [id], "Remittance_information", "BT-83");
    }
    for (const a of q(group, "cac:PayeeFinancialAccount")) b.bg(pi, "CREDIT_TRANSFER", "BG-17", g => {
      b.bt(g, q(a, "cbc:ID"), "Payment_account_identifier", "BT-84", "id");
      b.bt(g, q(a, "cbc:Name"), "Payment_account_name", "BT-85");
      b.bt(g, q(a, "cac:FinancialInstitutionBranch/cbc:ID"), "Payment_service_provider_identifier", "BT-86", "id");
    });
    for (const c of q(group, "cac:CardAccount")) b.bg(pi, "PAYMENT_CARD_INFORMATION", "BG-18", g => {
      b.bt(g, q(c, "cbc:PrimaryAccountNumberID"), "Payment_card_primary_account_number", "BT-87");
      b.bt(g, q(c, "cbc:HolderName"), "Payment_card_holder_name", "BT-88");
    });
    for (const m of q(group, "cac:PaymentMandate")) b.bg(pi, "DIRECT_DEBIT", "BG-19", g => {
      b.bt(g, q(m, "cbc:ID"), "Mandate_reference_identifier", "BT-89", "id");
      b.bt(g, sepa, "Bank_assigned_creditor_identifier", "BT-90", "id");
      b.bt(g, q(m, "cac:PayerFinancialAccount/cbc:ID"), "Debited_account_identifier", "BT-91", "id");
    });
  }

  // BG-20/21: document level allowances and charges, told apart by ChargeIndicator
  const charges = (ctx: Element, charge: boolean) => q(ctx, "cac:AllowanceCharge").filter(a => q(a, "cbc:ChargeIndicator").some(i => str(i) === String(charge)));
  const after = (a: Element, path: string, charge: boolean) => q(a, path).filter(e => precedingIs(e, "cbc:ChargeIndicator", String(charge)));
  for (const [charge, name, id, p, ids] of [
    [false, "DOCUMENT_LEVEL_ALLOWANCES", "BG-20", "Document_level_allowance_", ["BT-92", "BT-93", "BT-94", "BT-95", "BT-96", "BT-97", "BT-98"]],
    [true, "DOCUMENT_LEVEL_CHARGES", "BG-21", "Document_level_charge_", ["BT-99", "BT-100", "BT-101", "BT-102", "BT-103", "BT-104", "BT-105"]],
  ] as const) {
    for (const a of charges(root, charge)) b.bg(x, name, id, g => {
      b.bt(g, after(a, "cbc:Amount", charge), p + "amount", ids[0]);
      b.bt(g, after(a, "cbc:BaseAmount", charge), p + "base_amount", ids[1]);
      b.bt(g, after(a, "cbc:MultiplierFactorNumeric", charge), p + "percentage", ids[2]);
      // KoSIT requires the VAT tax scheme for allowances only
      b.bt(g, q(a, "cac:TaxCategory/cbc:ID").filter(e => charge || taxSchemeVat(e)), p + "VAT_category_code", ids[3]);
      b.bt(g, q(a, "cac:TaxCategory/cbc:Percent"), p + "VAT_rate", ids[4]);
      b.bt(g, after(a, "cbc:AllowanceChargeReason", charge), p + "reason", ids[5]);
      b.bt(g, after(a, "cbc:AllowanceChargeReasonCode", charge), p + "reason_code", ids[6]);
    });
  }

  const currency = (path: string) => q(root, path).map(str);
  for (const t of q(root, "cac:LegalMonetaryTotal")) b.bg(x, "DOCUMENT_TOTALS", "BG-22", g => {
    const taxAmount = (codes: string[]) => q(root, "cac:TaxTotal/cbc:TaxAmount").filter(e => e.hasAttribute("currencyID") && codes.includes(e.getAttribute("currencyID")!));
    b.bt(g, q(t, "cbc:LineExtensionAmount"), "Sum_of_Invoice_line_net_amount", "BT-106");
    b.bt(g, q(t, "cbc:AllowanceTotalAmount"), "Sum_of_allowances_on_document_level", "BT-107");
    b.bt(g, q(t, "cbc:ChargeTotalAmount"), "Sum_of_charges_on_document_level", "BT-108");
    b.bt(g, q(t, "cbc:TaxExclusiveAmount"), "Invoice_total_amount_without_VAT", "BT-109");
    b.bt(g, taxAmount(currency("cbc:DocumentCurrencyCode")), "Invoice_total_VAT_amount", "BT-110");
    b.bt(g, taxAmount(currency("cbc:TaxCurrencyCode")), "Invoice_total_VAT_amount_in_accounting_currency", "BT-111");
    b.bt(g, q(t, "cbc:TaxInclusiveAmount"), "Invoice_total_amount_with_VAT", "BT-112");
    b.bt(g, q(t, "cbc:PrepaidAmount"), "Paid_amount", "BT-113");
    b.bt(g, q(t, "cbc:PayableRoundingAmount"), "Rounding_amount", "BT-114");
    b.bt(g, q(t, "cbc:PayableAmount"), "Amount_due_for_payment", "BT-115");
  });

  for (const s of q(root, "cac:TaxTotal/cac:TaxSubtotal")) b.bg(x, "VAT_BREAKDOWN", "BG-23", g => {
    b.bt(g, q(s, "cbc:TaxableAmount"), "VAT_category_taxable_amount", "BT-116");
    b.bt(g, q(s, "cbc:TaxAmount"), "VAT_category_tax_amount", "BT-117");
    b.bt(g, q(s, "cac:TaxCategory/cbc:ID").filter(taxSchemeVat), "VAT_category_code", "BT-118");
    b.bt(g, q(s, "cac:TaxCategory/cbc:Percent"), "VAT_category_rate", "BT-119");
    b.bt(g, q(s, "cac:TaxCategory/cbc:TaxExemptionReason"), "VAT_exemption_reason_text", "BT-120");
    b.bt(g, q(s, "cac:TaxCategory/cbc:TaxExemptionReasonCode"), "VAT_exemption_reason_code", "BT-121");
  });

  for (const d of q(root, "cac:AdditionalDocumentReference").filter(d => !credit || !q(d, "cbc:DocumentTypeCode").some(c => isFifty(str(c))))) {
    b.bg(x, "ADDITIONAL_SUPPORTING_DOCUMENTS", "BG-24", g => {
      b.bt(g, q(d, "cbc:ID"), "Supporting_document_reference", "BT-122");
      b.bt(g, q(d, "cbc:DocumentDescription"), "Supporting_document_description", "BT-123");
      b.bt(g, q(d, "cac:Attachment/cac:ExternalReference/cbc:URI"), "External_document_location", "BT-124");
      b.bt(g, q(d, "cac:Attachment/cbc:EmbeddedDocumentBinaryObject"), "Attached_document", "BT-125", "bin");
    });
  }

  // BG-25 and sub lines (XRechnung extension); same fields, different group numbers
  const MAIN = { line: ["INVOICE_LINE", "BG-25"], period: "BG-26", allow: "BG-27", charge: "BG-28", price: "BG-29", vat: "BG-30", item: "BG-31", attrs: "BG-32" };
  const SUBIDS = { line: ["SUB_INVOICE_LINE", "BG-DEX-01"], period: "BG-DEX-05", allow: "BG-DEX-03", charge: "BG-DEX-04", price: "BG-DEX-07", vat: "BG-DEX-06", item: "BG-DEX-02", attrs: "BG-DEX-08" };
  const line = (parent: Element, l: Element, ids: typeof MAIN) => b.bg(parent, ids.line[0], ids.line[1], g => {
    b.bt(g, q(l, "cbc:ID"), "Invoice_line_identifier", "BT-126", "id");
    b.bt(g, q(l, "cbc:Note"), "Invoice_line_note", "BT-127");
    b.bt(g, q(l, "cac:DocumentReference/cbc:ID").filter(e => followingIs(e, "cbc:DocumentTypeCode", "130")), "Invoice_line_object_identifier", "BT-128", "id");
    b.bt(g, q(l, QTY), "Invoiced_quantity", "BT-129");
    b.bt(g, attr(q(l, QTY), "unitCode"), "Invoiced_quantity_unit_of_measure_code", "BT-130");
    b.bt(g, q(l, "cbc:LineExtensionAmount"), "Invoice_line_net_amount", "BT-131");
    b.bt(g, q(l, "cac:OrderLineReference/cbc:LineID"), "Referenced_purchase_order_line_reference", "BT-132");
    b.bt(g, q(l, "cbc:AccountingCost"), "Invoice_line_Buyer_accounting_reference", "BT-133");
    for (const p of q(l, "cac:InvoicePeriod")) b.bg(g, "INVOICE_LINE_PERIOD", ids.period, h => {
      b.bt(h, q(p, "cbc:StartDate"), "Invoice_line_period_start_date", "BT-134", "date");
      b.bt(h, q(p, "cbc:EndDate"), "Invoice_line_period_end_date", "BT-135", "date");
    });
    for (const [charge, name, id, p, n] of [
      [false, "INVOICE_LINE_ALLOWANCES", ids.allow, "Invoice_line_allowance_", ["BT-136", "BT-137", "BT-138", "BT-139", "BT-140"]],
      [true, "INVOICE_LINE_CHARGES", ids.charge, "Invoice_line_charge_", ["BT-141", "BT-142", "BT-143", "BT-144", "BT-145"]],
    ] as const) {
      for (const a of charges(l, charge)) b.bg(g, name, id, h => {
        b.bt(h, after(a, "cbc:Amount", charge), p + "amount", n[0]);
        b.bt(h, after(a, "cbc:BaseAmount", charge), p + "base_amount", n[1]);
        b.bt(h, after(a, "cbc:MultiplierFactorNumeric", charge), p + "percentage", n[2]);
        b.bt(h, after(a, "cbc:AllowanceChargeReason", charge), p + "reason", n[3]);
        b.bt(h, after(a, "cbc:AllowanceChargeReasonCode", charge), p + "reason_code", n[4]);
      });
    }
    for (const pr of q(l, "cac:Price")) b.bg(g, "PRICE_DETAILS", ids.price, h => {
      const discounts = q(pr, "cac:AllowanceCharge");
      b.bt(h, q(pr, "cbc:PriceAmount"), "Item_net_price", "BT-146");
      b.bt(h, discounts.flatMap(a => after(a, "cbc:Amount", false)), "Item_price_discount", "BT-147");
      b.bt(h, discounts.flatMap(a => after(a, "cbc:BaseAmount", false)), "Item_gross_price", "BT-148");
      b.bt(h, q(pr, "cbc:BaseQuantity"), "Item_price_base_quantity", "BT-149");
      b.bt(h, attr(q(pr, "cbc:BaseQuantity"), "unitCode"), "Item_price_base_quantity_unit_of_measure", "BT-150");
    });
    for (const t of q(l, "cac:Item/cac:ClassifiedTaxCategory")) b.bg(g, "LINE_VAT_INFORMATION", ids.vat, h => {
      b.bt(h, q(t, "cbc:ID").filter(e => !credit || taxSchemeVat(e)), "Invoiced_item_VAT_category_code", "BT-151");
      b.bt(h, q(t, "cbc:Percent"), "Invoiced_item_VAT_rate", "BT-152");
    });
    for (const it of q(l, "cac:Item")) b.bg(g, "ITEM_INFORMATION", ids.item, h => {
      b.bt(h, q(it, "cbc:Name"), "Item_name", "BT-153");
      b.bt(h, q(it, "cbc:Description"), "Item_description", "BT-154");
      b.bt(h, q(it, "cac:SellersItemIdentification/cbc:ID"), "Item_Sellers_identifier", "BT-155", "id");
      b.bt(h, q(it, "cac:BuyersItemIdentification/cbc:ID"), "Item_Buyers_identifier", "BT-156", "id");
      b.bt(h, q(it, "cac:StandardItemIdentification/cbc:ID"), "Item_standard_identifier", "BT-157", "id");
      b.bt(h, q(it, "cac:CommodityClassification/cbc:ItemClassificationCode"), "Item_classification_identifier", "BT-158", "id");
      b.bt(h, q(it, "cac:OriginCountry/cbc:IdentificationCode"), "Item_country_of_origin", "BT-159");
      for (const p of q(it, "cac:AdditionalItemProperty")) b.bg(h, "ITEM_ATTRIBUTES", ids.attrs, k => {
        b.bt(k, q(p, "cbc:Name"), "Item_attribute_name", "BT-160");
        b.bt(k, q(p, "cbc:Value"), "Item_attribute_value", "BT-161");
      });
    });
    for (const s of q(l, SUB)) line(g, s, SUBIDS);
  });
  for (const l of q(root, LINE)) line(x, l, MAIN);

  if (!credit) for (const p of q(root, "cac:PrepaidPayment")) b.bg(x, "THIRD_PARTY_PAYMENT", "BG-DEX-09", g => {
    b.bt(g, q(p, "cbc:ID"), "Third_party_payment_type", "BT-DEX-001");
    b.bt(g, q(p, "cbc:PaidAmount"), "Third_party_payment_amount", "BT-DEX-002");
    b.bt(g, q(p, "cbc:InstructionID"), "Third_party_payment_description", "BT-DEX-003");
  });
  return b.doc;
}

const taxSchemeIds = (e: Element) => q(followingSiblings(e, "cac:TaxScheme"), "cbc:ID").map(str);
/** cbc:ID[following-sibling::cac:TaxScheme/cbc:ID = 'VAT'] */
const taxSchemeVat = (e: Element) => taxSchemeIds(e).includes("VAT");
