// Detects UBL Invoice/CreditNote or UN/CEFACT CII and returns the unified XRechnung data model.
import { ciiToXr } from "./cii.ts";
import { ublToXr } from "./ubl.ts";

export { XR } from "./dom.ts";

/** XRechnung version whose fields the parsers fully know (basis: KoSIT stylesheets 3.0.2). */
export const SUPPORTED_VERSION = 3.0;

const UBL_INVOICE = "urn:oasis:names:specification:ubl:schema:xsd:Invoice-2";
const UBL_CREDIT = "urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2";
const CII = "urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100";

export type Syntax = "UBL" | "CII";

/** null if the root element is none of the supported formats */
export function toXr(src: Document): { model: Document; syntax: Syntax } | null {
  const r = src.documentElement;
  if (!r) return null;
  if ((r.namespaceURI === UBL_INVOICE && r.localName === "Invoice") || (r.namespaceURI === UBL_CREDIT && r.localName === "CreditNote")) {
    return { model: ublToXr(r, src.implementation), syntax: "UBL" };
  }
  if (r.namespaceURI === CII && r.localName === "CrossIndustryInvoice") return { model: ciiToXr(r, src.implementation), syntax: "CII" };
  return null;
}
