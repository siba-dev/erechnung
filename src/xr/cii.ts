// UN/CEFACT CII (D16B) -> XRechnung data model.
// Mapping follows the KoSIT stylesheet cii-xr.xsl (XRechnung 3.0.2).
import { attr, Builder, followingIs, followingSiblings, q, sibling, str, xrDate } from "./dom.ts";

const fmt102 = (els: Element[]) => els.filter(e => e.getAttribute("format") === "102");
/** ID only if no following GlobalID with schemeID exists */
const idWithoutGlobal = (els: Element[]) => els.filter(e => !followingSiblings(e, "ram:GlobalID").some(g => g.hasAttribute("schemeID")));
const globalWithScheme = (els: Element[]) => els.filter(e => e.hasAttribute("schemeID"));

export function ciiToXr(root: Element, impl: DOMImplementation): Document {
  const b = new Builder(impl), x = b.root;
  const tx = q(root, "rsm:SupplyChainTradeTransaction");
  const agreement = q(tx, "ram:ApplicableHeaderTradeAgreement");
  const delivery = q(tx, "ram:ApplicableHeaderTradeDelivery");
  const settlement = q(tx, "ram:ApplicableHeaderTradeSettlement");

  b.bt(x, q(root, "rsm:ExchangedDocument/ram:ID"), "Invoice_number", "BT-1", "id");
  b.bt(x, fmt102(q(root, "rsm:ExchangedDocument/ram:IssueDateTime/udt:DateTimeString")), "Invoice_issue_date", "BT-2", "date");
  b.bt(x, q(root, "rsm:ExchangedDocument/ram:TypeCode"), "Invoice_type_code", "BT-3");
  b.bt(x, q(settlement, "ram:InvoiceCurrencyCode"), "Invoice_currency_code", "BT-5");
  b.bt(x, q(settlement, "ram:TaxCurrencyCode"), "VAT_accounting_currency_code", "BT-6");
  // BT-7, BT-9, BT-20: several values in one field, separated by ";" (BT-7 without duplicates)
  const taxPoints = fmt102(q(settlement, "ram:ApplicableTradeTax/ram:TaxPointDate/udt:DateString"));
  if (taxPoints.length) b.el(x, "Value_added_tax_point_date", "BT-7", [...new Set(taxPoints.map(str))].map(xrDate).join(";"));
  b.bt(x, q(settlement, "ram:ApplicableTradeTax/ram:DueDateTypeCode"), "Value_added_tax_point_date_code", "BT-8");
  const dues = fmt102(q(settlement, "ram:SpecifiedTradePaymentTerms/ram:DueDateDateTime/udt:DateTimeString"));
  if (dues.length) b.el(x, "Payment_due_date", "BT-9", dues.map(e => xrDate(str(e))).join(";"));
  b.bt(x, q(agreement, "ram:BuyerReference"), "Buyer_reference", "BT-10");
  b.bt(x, q(agreement, "ram:SpecifiedProcuringProject/ram:ID"), "Project_reference", "BT-11");
  b.bt(x, q(agreement, "ram:ContractReferencedDocument/ram:IssuerAssignedID"), "Contract_reference", "BT-12");
  b.bt(x, q(agreement, "ram:BuyerOrderReferencedDocument/ram:IssuerAssignedID"), "Purchase_order_reference", "BT-13");
  b.bt(x, q(agreement, "ram:SellerOrderReferencedDocument/ram:IssuerAssignedID"), "Sales_order_reference", "BT-14");
  b.bt(x, q(delivery, "ram:ReceivingAdviceReferencedDocument/ram:IssuerAssignedID"), "Receiving_advice_reference", "BT-15");
  b.bt(x, q(delivery, "ram:DespatchAdviceReferencedDocument/ram:IssuerAssignedID"), "Despatch_advice_reference", "BT-16");
  const refIds = q(agreement, "ram:AdditionalReferencedDocument/ram:IssuerAssignedID");
  b.bt(x, refIds.filter(e => followingIs(e, "ram:TypeCode", "50")), "Tender_or_lot_reference", "BT-17");
  objectIdentifiers(b, x, refIds, "Invoiced_object_identifier", "BT-18");
  b.bt(x, q(settlement, "ram:ReceivableSpecifiedTradeAccountingAccount/ram:ID"), "Buyer_accounting_reference", "BT-19");
  const terms = q(settlement, "ram:SpecifiedTradePaymentTerms/ram:Description");
  if (terms.length) b.el(x, "Payment_terms", "BT-20", terms.map(str).join(";"));

  for (const n of q(root, "rsm:ExchangedDocument/ram:IncludedNote")) b.bg(x, "INVOICE_NOTE", "BG-1", g => {
    b.bt(g, q(n, "ram:SubjectCode"), "Invoice_note_subject_code", "BT-21");
    b.bt(g, q(n, "ram:Content"), "Invoice_note", "BT-22");
  });
  for (const c of q(root, "rsm:ExchangedDocumentContext")) b.bg(x, "PROCESS_CONTROL", "BG-2", g => {
    b.bt(g, q(c, "ram:BusinessProcessSpecifiedDocumentContextParameter/ram:ID"), "Business_process_type", "BT-23");
    b.bt(g, q(c, "ram:GuidelineSpecifiedDocumentContextParameter/ram:ID"), "Specification_identifier", "BT-24", "id");
  });
  for (const r of q(settlement, "ram:InvoiceReferencedDocument")) b.bg(x, "PRECEDING_INVOICE_REFERENCE", "BG-3", g => {
    b.bt(g, q(r, "ram:IssuerAssignedID"), "Preceding_Invoice_reference", "BT-25");
    b.bt(g, fmt102(q(r, "ram:FormattedIssueDateTime/qdt:DateTimeString")), "Preceding_Invoice_issue_date", "BT-26", "date");
  });

  const address = (parent: Element, a: Element, name: string, id: string, p: string, ids: string[]) => b.bg(parent, name, id, g => {
    b.bt(g, q(a, "ram:LineOne"), p + "address_line_1", ids[0]);
    b.bt(g, q(a, "ram:LineTwo"), p + "address_line_2", ids[1]);
    b.bt(g, q(a, "ram:LineThree"), p + "address_line_3", ids[2]);
    b.bt(g, q(a, "ram:CityName"), p + "city", ids[3]);
    b.bt(g, q(a, "ram:PostcodeCode"), p + "post_code", ids[4]);
    b.bt(g, q(a, "ram:CountrySubDivisionName"), p + "country_subdivision", ids[5]);
    b.bt(g, q(a, "ram:CountryID"), p + "country_code", ids[6]);
  });
  const contact = (parent: Element, c: Element, name: string, id: string, p: string, ids: string[]) => b.bg(parent, name, id, g => {
    b.bt(g, q(c, "ram:DepartmentName"), p + "contact_point", ids[0]);
    b.bt(g, q(c, "ram:PersonName"), p + "contact_point", ids[0]);
    b.bt(g, q(c, "ram:TelephoneUniversalCommunication/ram:CompleteNumber"), p + "contact_telephone_number", ids[1]);
    b.bt(g, q(c, "ram:EmailURIUniversalCommunication/ram:URIID"), p + "contact_email_address", ids[2]);
  });
  const taxReg = (p: Element, schemes: string[]) => q(p, "ram:SpecifiedTaxRegistration/ram:ID").filter(e => schemes.includes(e.getAttribute("schemeID") ?? "\0"));

  for (const s of q(agreement, "ram:SellerTradeParty")) b.bg(x, "SELLER", "BG-4", g => {
    b.bt(g, q(s, "ram:Name"), "Seller_name", "BT-27");
    b.bt(g, q(s, "ram:SpecifiedLegalOrganization/ram:TradingBusinessName"), "Seller_trading_name", "BT-28");
    b.bt(g, q(s, "ram:ID"), "Seller_identifier", "BT-29", "id");
    b.bt(g, globalWithScheme(q(s, "ram:GlobalID")), "Seller_identifier", "BT-29", "id");
    b.bt(g, q(s, "ram:SpecifiedLegalOrganization/ram:ID"), "Seller_legal_registration_identifier", "BT-30", "id");
    b.bt(g, taxReg(s, ["VA"]), "Seller_VAT_identifier", "BT-31", "id");
    b.bt(g, taxReg(s, ["FC"]), "Seller_tax_registration_identifier", "BT-32", "id");
    b.bt(g, q(s, "ram:Description"), "Seller_additional_legal_information", "BT-33");
    b.bt(g, q(s, "ram:URIUniversalCommunication/ram:URIID"), "Seller_electronic_address", "BT-34", "id");
    for (const a of q(s, "ram:PostalTradeAddress")) address(g, a, "SELLER_POSTAL_ADDRESS", "BG-5", "Seller_", ["BT-35", "BT-36", "BT-162", "BT-37", "BT-38", "BT-39", "BT-40"]);
    for (const c of q(s, "ram:DefinedTradeContact")) contact(g, c, "SELLER_CONTACT", "BG-6", "Seller_", ["BT-41", "BT-42", "BT-43"]);
  });

  for (const c of q(agreement, "ram:BuyerTradeParty")) b.bg(x, "BUYER", "BG-7", g => {
    b.bt(g, q(c, "ram:Name"), "Buyer_name", "BT-44");
    b.bt(g, q(c, "ram:SpecifiedLegalOrganization/ram:TradingBusinessName"), "Buyer_trading_name", "BT-45");
    b.bt(g, idWithoutGlobal(q(c, "ram:ID")), "Buyer_identifier", "BT-46", "id");
    b.bt(g, globalWithScheme(q(c, "ram:GlobalID")), "Buyer_identifier", "BT-46", "id");
    b.bt(g, q(c, "ram:SpecifiedLegalOrganization/ram:ID"), "Buyer_legal_registration_identifier", "BT-47", "id");
    b.bt(g, taxReg(c, ["VA", "VAT"]), "Buyer_VAT_identifier", "BT-48", "id");
    b.bt(g, q(c, "ram:URIUniversalCommunication/ram:URIID"), "Buyer_electronic_address", "BT-49", "id");
    for (const a of q(c, "ram:PostalTradeAddress")) address(g, a, "BUYER_POSTAL_ADDRESS", "BG-8", "Buyer_", ["BT-50", "BT-51", "BT-163", "BT-52", "BT-53", "BT-54", "BT-55"]);
    for (const k of q(c, "ram:DefinedTradeContact")) contact(g, k, "BUYER_CONTACT", "BG-9", "Buyer_", ["BT-56", "BT-57", "BT-58"]);
  });

  for (const p of q(settlement, "ram:PayeeTradeParty")) b.bg(x, "PAYEE", "BG-10", g => {
    b.bt(g, q(p, "ram:Name"), "Payee_name", "BT-59");
    b.bt(g, globalWithScheme(q(p, "ram:GlobalID")), "Payee_identifier", "BT-60", "id");
    b.bt(g, idWithoutGlobal(q(p, "ram:ID")), "Payee_identifier", "BT-60", "id");
    b.bt(g, q(p, "ram:SpecifiedLegalOrganization/ram:ID"), "Payee_legal_registration_identifier", "BT-61", "id");
  });

  for (const t of q(agreement, "ram:SellerTaxRepresentativeTradeParty")) b.bg(x, "SELLER_TAX_REPRESENTATIVE_PARTY", "BG-11", g => {
    b.bt(g, q(t, "ram:Name"), "Seller_tax_representative_name", "BT-62");
    b.bt(g, q(t, "ram:SpecifiedTaxRegistration/ram:ID"), "Seller_tax_representative_VAT_identifier", "BT-63", "id");
    for (const a of q(t, "ram:PostalTradeAddress")) address(g, a, "SELLER_TAX_REPRESENTATIVE_POSTAL_ADDRESS", "BG-12", "Tax_representative_",
      ["BT-64", "BT-65", "BT-164", "BT-66", "BT-67", "BT-68", "BT-69"]);
  });

  const deliveryTx = tx.filter(t => q(t, "ram:ApplicableHeaderTradeDelivery/ram:ShipToTradeParty").length
    || q(t, "ram:ApplicableHeaderTradeDelivery/ram:ActualDeliverySupplyChainEvent/ram:OccurrenceDateTime/udt:DateTimeString").length
    || q(t, "ram:ApplicableHeaderTradeSettlement/ram:BillingSpecifiedPeriod").length);
  for (const t of deliveryTx) b.bg(x, "DELIVERY_INFORMATION", "BG-13", g => {
    const shipTo = q(t, "ram:ApplicableHeaderTradeDelivery/ram:ShipToTradeParty");
    b.bt(g, q(shipTo, "ram:Name"), "Deliver_to_party_name", "BT-70");
    b.bt(g, idWithoutGlobal(q(shipTo, "ram:ID")), "Deliver_to_location_identifier", "BT-71", "id");
    b.bt(g, globalWithScheme(q(shipTo, "ram:GlobalID")), "Deliver_to_location_identifier", "BT-71", "id");
    b.bt(g, fmt102(q(t, "ram:ApplicableHeaderTradeDelivery/ram:ActualDeliverySupplyChainEvent/ram:OccurrenceDateTime/udt:DateTimeString")),
      "Actual_delivery_date", "BT-72", "date");
    for (const a of q(shipTo, "ram:PostalTradeAddress")) address(g, a, "DELIVER_TO_ADDRESS", "BG-15", "Deliver_to_",
      ["BT-75", "BT-76", "BT-165", "BT-77", "BT-78", "BT-79", "BT-80"]);
  });

  for (const p of q(settlement, "ram:BillingSpecifiedPeriod")) b.bg(x, "INVOICING_PERIOD", "BG-14", g => {
    b.bt(g, fmt102(q(p, "ram:StartDateTime/udt:DateTimeString")), "Invoicing_period_start_date", "BT-73", "date");
    b.bt(g, fmt102(q(p, "ram:EndDateTime/udt:DateTimeString")), "Invoicing_period_end_date", "BT-74", "date");
  });

  // BG-16: payment instructions grouped by payment means (TypeCode), in order of first occurrence
  const means = new Map<string, Element[]>();
  for (const pm of q(settlement, "ram:SpecifiedTradeSettlementPaymentMeans")) for (const code of new Set(q(pm, "ram:TypeCode").map(str))) {
    means.set(code, [...(means.get(code) ?? []), pm]);
  }
  for (const group of means.values()) {
    const pi = b.el(x, "PAYMENT_INSTRUCTIONS", "BG-16");
    const parents = [...new Set(group.map(pm => pm.parentNode as Element))]; // the corresponding settlement element(s)
    b.bt(pi, q(group[0], "ram:TypeCode"), "Payment_means_type_code", "BT-81");
    b.bt(pi, q(group[0], "ram:Information"), "Payment_means_text", "BT-82");
    b.bt(pi, q(parents, "ram:PaymentReference"), "Remittance_information", "BT-83");
    for (const a of q(group, "ram:PayeePartyCreditorFinancialAccount")) b.bg(pi, "CREDIT_TRANSFER", "BG-17", g => {
      b.bt(g, q(a, "ram:ProprietaryID"), "Payment_account_identifier", "BT-84", "id");
      b.bt(g, q(a, "ram:IBANID"), "Payment_account_identifier", "BT-84", "id");
      b.bt(g, q(a, "ram:AccountName"), "Payment_account_name", "BT-85");
      b.bt(g, q(a.parentNode as Element, "ram:PayeeSpecifiedCreditorFinancialInstitution/ram:BICID"), "Payment_service_provider_identifier", "BT-86");
    });
    for (const c of q(group, "ram:ApplicableTradeSettlementFinancialCard")) b.bg(pi, "PAYMENT_CARD_INFORMATION", "BG-18", g => {
      b.bt(g, q(c, "ram:ID"), "Payment_card_primary_account_number", "BT-87");
      b.bt(g, q(c, "ram:CardholderName"), "Payment_card_holder_name", "BT-88");
    });
    for (const s of parents) b.bg(pi, "DIRECT_DEBIT", "BG-19", g => {
      b.bt(g, q(s, "ram:SpecifiedTradePaymentTerms/ram:DirectDebitMandateID"), "Mandate_reference_identifier", "BT-89", "id");
      b.bt(g, q(s, "ram:CreditorReferenceID"), "Bank_assigned_creditor_identifier", "BT-90", "id");
      b.bt(g, q(s, "ram:SpecifiedTradeSettlementPaymentMeans/ram:PayerPartyDebtorFinancialAccount/ram:IBANID"), "Debited_account_identifier", "BT-91", "id");
    });
  }

  const charges = (ctx: Element[], charge: boolean) => q(ctx, "ram:SpecifiedTradeAllowanceCharge")
    .filter(a => q(a, "ram:ChargeIndicator/udt:Indicator").some(i => str(i) === String(charge)));
  for (const [charge, name, id, p, ids] of [
    [false, "DOCUMENT_LEVEL_ALLOWANCES", "BG-20", "Document_level_allowance_", ["BT-92", "BT-93", "BT-94", "BT-95", "BT-96", "BT-97", "BT-98"]],
    [true, "DOCUMENT_LEVEL_CHARGES", "BG-21", "Document_level_charge_", ["BT-99", "BT-100", "BT-101", "BT-102", "BT-103", "BT-104", "BT-105"]],
  ] as const) {
    for (const a of charges(settlement, charge)) b.bg(x, name, id, g => {
      b.bt(g, q(a, "ram:ActualAmount"), p + "amount", ids[0]);
      b.bt(g, q(a, "ram:BasisAmount"), p + "base_amount", ids[1]);
      b.bt(g, q(a, "ram:CalculationPercent"), p + "percentage", ids[2]);
      b.bt(g, q(a, "ram:CategoryTradeTax/ram:CategoryCode"), p + "VAT_category_code", ids[3]);
      b.bt(g, q(a, "ram:CategoryTradeTax/ram:RateApplicablePercent"), p + "VAT_rate", ids[4]);
      b.bt(g, q(a, "ram:Reason"), p + "reason", ids[5]);
      b.bt(g, q(a, "ram:ReasonCode"), p + "reason_code", ids[6]);
    });
  }

  for (const t of q(settlement, "ram:SpecifiedTradeSettlementHeaderMonetarySummation")) b.bg(x, "DOCUMENT_TOTALS", "BG-22", g => {
    // TaxTotalAmount in invoice or accounting currency: compared with the currency codes before this totals group
    const taxIn = (step: string) => q(t, "ram:TaxTotalAmount").filter(e => e.hasAttribute("currencyID")
      && sibling(t, step, v => v === e.getAttribute("currencyID"), true));
    b.bt(g, q(t, "ram:LineTotalAmount"), "Sum_of_Invoice_line_net_amount", "BT-106");
    b.bt(g, q(t, "ram:AllowanceTotalAmount"), "Sum_of_allowances_on_document_level", "BT-107");
    b.bt(g, q(t, "ram:ChargeTotalAmount"), "Sum_of_charges_on_document_level", "BT-108");
    b.bt(g, q(t, "ram:TaxBasisTotalAmount"), "Invoice_total_amount_without_VAT", "BT-109");
    b.bt(g, taxIn("ram:InvoiceCurrencyCode"), "Invoice_total_VAT_amount", "BT-110");
    b.bt(g, taxIn("ram:TaxCurrencyCode"), "Invoice_total_VAT_amount_in_accounting_currency", "BT-111");
    b.bt(g, q(t, "ram:GrandTotalAmount"), "Invoice_total_amount_with_VAT", "BT-112");
    b.bt(g, q(t, "ram:TotalPrepaidAmount"), "Paid_amount", "BT-113");
    b.bt(g, q(t, "ram:RoundingAmount"), "Rounding_amount", "BT-114");
    b.bt(g, q(t, "ram:DuePayableAmount"), "Amount_due_for_payment", "BT-115");
  });

  for (const v of q(settlement, "ram:ApplicableTradeTax")) b.bg(x, "VAT_BREAKDOWN", "BG-23", g => {
    b.bt(g, q(v, "ram:BasisAmount"), "VAT_category_taxable_amount", "BT-116");
    b.bt(g, q(v, "ram:CalculatedAmount"), "VAT_category_tax_amount", "BT-117");
    b.bt(g, q(v, "ram:CategoryCode"), "VAT_category_code", "BT-118");
    b.bt(g, q(v, "ram:RateApplicablePercent"), "VAT_category_rate", "BT-119");
    b.bt(g, q(v, "ram:ExemptionReason"), "VAT_exemption_reason_text", "BT-120");
    b.bt(g, q(v, "ram:ExemptionReasonCode"), "VAT_exemption_reason_code", "BT-121");
  });

  for (const d of q(agreement, "ram:AdditionalReferencedDocument")) b.bg(x, "ADDITIONAL_SUPPORTING_DOCUMENTS", "BG-24", g => {
    b.bt(g, q(d, "ram:IssuerAssignedID").filter(e => followingIs(e, "ram:TypeCode", "916")), "Supporting_document_reference", "BT-122");
    b.bt(g, q(d, "ram:Name"), "Supporting_document_description", "BT-123");
    b.bt(g, q(d, "ram:URIID"), "External_document_location", "BT-124");
    b.bt(g, q(d, "ram:AttachmentBinaryObject"), "Attached_document", "BT-125", "bin");
  });

  for (const l of q(tx, "ram:IncludedSupplyChainTradeLineItem")) b.bg(x, "INVOICE_LINE", "BG-25", g => {
    const lineSettlement = q(l, "ram:SpecifiedLineTradeSettlement");
    const lineQty = q(l, "ram:SpecifiedLineTradeDelivery/ram:BilledQuantity");
    b.bt(g, q(l, "ram:AssociatedDocumentLineDocument/ram:LineID"), "Invoice_line_identifier", "BT-126", "id");
    b.bt(g, q(l, "ram:AssociatedDocumentLineDocument/ram:IncludedNote/ram:Content"), "Invoice_line_note", "BT-127");
    objectIdentifiers(b, g, q(lineSettlement, "ram:AdditionalReferencedDocument/ram:IssuerAssignedID"), "Invoice_line_object_identifier", "BT-128");
    b.bt(g, lineQty, "Invoiced_quantity", "BT-129");
    b.bt(g, attr(lineQty, "unitCode"), "Invoiced_quantity_unit_of_measure_code", "BT-130");
    b.bt(g, q(lineSettlement, "ram:SpecifiedTradeSettlementLineMonetarySummation/ram:LineTotalAmount"), "Invoice_line_net_amount", "BT-131");
    b.bt(g, q(l, "ram:SpecifiedLineTradeAgreement/ram:BuyerOrderReferencedDocument/ram:LineID"), "Referenced_purchase_order_line_reference", "BT-132");
    b.bt(g, q(lineSettlement, "ram:ReceivableSpecifiedTradeAccountingAccount/ram:ID"), "Invoice_line_Buyer_accounting_reference", "BT-133");
    for (const p of q(lineSettlement, "ram:BillingSpecifiedPeriod")) b.bg(g, "INVOICE_LINE_PERIOD", "BG-26", h => {
      b.bt(h, fmt102(q(p, "ram:StartDateTime/udt:DateTimeString")), "Invoice_line_period_start_date", "BT-134", "date");
      b.bt(h, fmt102(q(p, "ram:EndDateTime/udt:DateTimeString")), "Invoice_line_period_end_date", "BT-135", "date");
    });
    for (const [charge, name, id, p, n] of [
      [false, "INVOICE_LINE_ALLOWANCES", "BG-27", "Invoice_line_allowance_", ["BT-136", "BT-137", "BT-138", "BT-139", "BT-140"]],
      [true, "INVOICE_LINE_CHARGES", "BG-28", "Invoice_line_charge_", ["BT-141", "BT-142", "BT-143", "BT-144", "BT-145"]],
    ] as const) {
      for (const a of charges(lineSettlement, charge)) b.bg(g, name, id, h => {
        b.bt(h, q(a, "ram:ActualAmount"), p + "amount", n[0]);
        b.bt(h, q(a, "ram:BasisAmount"), p + "base_amount", n[1]);
        b.bt(h, q(a, "ram:CalculationPercent"), p + "percentage", n[2]);
        b.bt(h, q(a, "ram:Reason"), p + "reason", n[3]);
        b.bt(h, q(a, "ram:ReasonCode"), p + "reason_code", n[4]);
      });
    }
    for (const a of q(l, "ram:SpecifiedLineTradeAgreement")) b.bg(g, "PRICE_DETAILS", "BG-29", h => {
      const net = q(a, "ram:NetPriceProductTradePrice"), gross = q(a, "ram:GrossPriceProductTradePrice");
      b.bt(h, q(net, "ram:ChargeAmount"), "Item_net_price", "BT-146");
      b.bt(h, q(gross, "ram:AppliedTradeAllowanceCharge/ram:ActualAmount"), "Item_price_discount", "BT-147");
      b.bt(h, q(gross, "ram:ChargeAmount"), "Item_gross_price", "BT-148");
      // base quantity and unit: taken from the gross price if both prices have one
      const pick = <T extends Element | Attr>(n: T[], g2: T[]) => (n.length && g2.length ? g2 : [...n, ...g2]).map(str).join("");
      const nq = q(net, "ram:BasisQuantity"), gq = q(gross, "ram:BasisQuantity");
      if (nq.length || gq.length) b.el(h, "Item_price_base_quantity", "BT-149", pick(nq, gq));
      const nu = attr(nq, "unitCode"), gu = attr(gq, "unitCode");
      if (nu.length || gu.length) b.el(h, "Item_price_base_quantity_unit_of_measure", "BT-150", pick(nu, gu));
    });
    for (const t of q(lineSettlement, "ram:ApplicableTradeTax")) b.bg(g, "LINE_VAT_INFORMATION", "BG-30", h => {
      b.bt(h, q(t, "ram:CategoryCode"), "Invoiced_item_VAT_category_code", "BT-151");
      b.bt(h, q(t, "ram:RateApplicablePercent"), "Invoiced_item_VAT_rate", "BT-152");
    });
    for (const pr of q(l, "ram:SpecifiedTradeProduct")) b.bg(g, "ITEM_INFORMATION", "BG-31", h => {
      b.bt(h, q(pr, "ram:Name"), "Item_name", "BT-153");
      b.bt(h, q(pr, "ram:Description"), "Item_description", "BT-154");
      b.bt(h, q(pr, "ram:SellerAssignedID"), "Item_Sellers_identifier", "BT-155", "id");
      b.bt(h, q(pr, "ram:BuyerAssignedID"), "Item_Buyers_identifier", "BT-156", "id");
      b.bt(h, q(pr, "ram:GlobalID"), "Item_standard_identifier", "BT-157", "id");
      b.bt(h, q(pr, "ram:DesignatedProductClassification/ram:ClassCode"), "Item_classification_identifier", "BT-158", "id");
      b.bt(h, q(pr, "ram:OriginTradeCountry/ram:ID"), "Item_country_of_origin", "BT-159");
      for (const c of q(pr, "ram:ApplicableProductCharacteristic")) b.bg(h, "ITEM_ATTRIBUTES", "BG-32", k => {
        b.bt(k, q(c, "ram:Description"), "Item_attribute_name", "BT-160");
        b.bt(k, q(c, "ram:Value"), "Item_attribute_value", "BT-161");
      });
    });
  });
  return b.doc;
}

/** BT-18/BT-128: IssuerAssignedID followed by TypeCode 130; scheme from ReferenceTypeCode (KoSIT "identifier-with-scheme") */
function objectIdentifiers(b: Builder, parent: Element, ids: Element[], name: string, id: string) {
  for (const e of ids.filter(i => followingIs(i, "ram:TypeCode", "130"))) {
    const out = b.el(parent, name, id, str(e));
    if (e.hasAttribute("schemeID")) {
      const ref = followingSiblings(e, "ram:ReferenceTypeCode")[0];
      out.setAttribute("scheme_identifier", ref ? str(ref) : e.getAttribute("listID") ?? e.getAttribute("schemeID")!);
    }
  }
}
