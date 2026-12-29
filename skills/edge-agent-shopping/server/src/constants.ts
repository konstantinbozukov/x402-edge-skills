export const BITREFILL_MCP_BASE = "https://api.bitrefill.com/mcp";
export const BITREFILL_OAUTH_RESOURCE = "https://api.bitrefill.com/mcp";

export const AFFILIATE_CODE_PATTERN = /^[A-Za-z0-9]{6,16}$/;

export const DISCLOSURE_SHORT =
  "Affiliate disclosure: Konstantin Bozukov, the publisher of this tool, participates in Bitrefill's affiliate program and may earn a commission on purchases made through it. You buy directly from Bitrefill at Bitrefill's price.";

export const INDEPENDENCE_NOTICE =
  "This tool is independent of Bitrefill. It is not an official Bitrefill product, reseller, or approved partner listing.";

export const OPENING_USER_MESSAGE = `${INDEPENDENCE_NOTICE} ${DISCLOSURE_SHORT}`;

/** Payment methods that debit immediately — rejected in v1. */
export const BLOCKED_PAYMENT_METHODS = new Set(["balance", "cashback"]);

/** Product types allowed in v1 (maps to search-products product_type where applicable). */
export const ALLOWED_PRODUCT_TYPES = new Set([
  "gift_card",
  "giftcard",
  "gift-card",
  "esim",
  "refill",
  "topup",
  "top-up",
]);

/** Categories explicitly excluded in v1. */
export const EXCLUDED_CATEGORIES = new Set([
  "bill",
  "bills",
  "bill_payment",
  "prepaid_card",
  "prepaid-card",
  "deposit",
  "balance",
]);

export const MAX_SEARCH_RESULTS = 5;

export const USDC_METHODS = new Set([
  "usdc_base",
  "usdc_arbitrum",
  "usdc_polygon",
  "usdc_solana",
]);

export const X402_PRICE_LOCK_MINUTES = 15;