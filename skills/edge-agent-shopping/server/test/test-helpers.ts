import type { QuoteStore } from "../src/quote.js";

/** Test-only: simulate human approval without MCP elicitation. */
export function issueTestApproval(store: QuoteStore, quoteId: string): string {
  const approval = store.approveQuote(quoteId);
  if ("error" in approval) throw new Error(approval.error);
  return approval.approvalId;
}