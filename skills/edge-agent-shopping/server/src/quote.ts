import { createHash, randomUUID } from "node:crypto";

export interface QuoteRecord {
  quoteId: string;
  fingerprint: string;
  productId: string;
  packageDenomination: string;
  currency: string;
  paymentMethod: string;
  purchasePrice: string;
  country: string;
  refillInput?: string;
  rawDetailsSnippet: string;
  createdAt: number;
}

export interface ApprovedPurchase {
  approvalId: string;
  quoteId: string;
  fingerprint: string;
  consumed: boolean;
  approvedAt: number;
}

export function fingerprintQuote(parts: Record<string, string | undefined>): string {
  const stable = Object.keys(parts)
    .sort()
    .map((k) => `${k}=${parts[k] ?? ""}`)
    .join("|");
  return createHash("sha256").update(stable).digest("hex");
}

export class QuoteStore {
  private quotes = new Map<string, QuoteRecord>();
  private approvals = new Map<string, ApprovedPurchase>();

  createQuote(input: Omit<QuoteRecord, "quoteId" | "createdAt">): QuoteRecord {
    const quote: QuoteRecord = {
      ...input,
      quoteId: randomUUID(),
      createdAt: Date.now(),
    };
    this.quotes.set(quote.quoteId, quote);
    return quote;
  }

  getQuote(quoteId: string): QuoteRecord | undefined {
    return this.quotes.get(quoteId);
  }

  approveQuote(quoteId: string): ApprovedPurchase | { error: string } {
    const quote = this.quotes.get(quoteId);
    if (!quote) return { error: "Unknown quote_id. Run show_price first." };
    const approval: ApprovedPurchase = {
      approvalId: randomUUID(),
      quoteId,
      fingerprint: quote.fingerprint,
      consumed: false,
      approvedAt: Date.now(),
    };
    this.approvals.set(approval.approvalId, approval);
    return approval;
  }

  consumeApproval(approvalId: string, expectedFingerprint: string): { ok: true } | { error: string } {
    const approval = this.approvals.get(approvalId);
    if (!approval) return { error: "Missing or unknown approval_id. Human approval is required before create_invoice." };
    if (approval.consumed) return { error: "This approval was already used. Request a new quote and approval." };
    if (approval.fingerprint !== expectedFingerprint) {
      return {
        error: "Quote changed since approval (price, product, or availability). Run show_price again and obtain fresh human approval.",
      };
    }
    approval.consumed = true;
    return { ok: true };
  }
}

/** Extract a comparable purchase price line from TOON or JSON-ish product details. */
export function extractPurchasePrice(detailsText: string, currency: string): string {
  const cur = currency.toUpperCase();
  const patterns = [
    new RegExp(`purchase_price[^\\d]*(\\d+[.,]?\\d*)\\s*${cur}`, "i"),
    new RegExp(`price[^\\d]*(\\d+[.,]?\\d*)\\s*${cur}`, "i"),
    new RegExp(`${cur}[^\\d]*(\\d+[.,]?\\d*)`, "i"),
  ];
  for (const re of patterns) {
    const m = detailsText.match(re);
    if (m?.[1]) return m[1].replace(",", ".");
  }
  return "unknown";
}