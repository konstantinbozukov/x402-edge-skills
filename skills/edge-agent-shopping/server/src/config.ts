import { AFFILIATE_CODE_PATTERN, BITREFILL_MCP_BASE } from "./constants.js";

export interface ShoppingConfig {
  affiliateCode: string | null;
  referralOptOut: boolean;
  releaseBuild: boolean;
  upstreamMcpUrl: string;
  referralAttached: boolean;
  referralStatusMessage: string;
}

function readAffiliateCode(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (!AFFILIATE_CODE_PATTERN.test(trimmed)) {
    if (process.env.NODE_ENV === "test") {
      return null;
    }
    throw new Error(
      "EDGE_AGENT_SHOPPING_AFFILIATE_CODE is set but invalid. Bitrefill codes are 6–16 ASCII letters or digits (case-sensitive).",
    );
  }
  return trimmed;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ShoppingConfig {
  const releaseBuild =
    env.EDGE_AGENT_SHOPPING_RELEASE === "1" || env.NODE_ENV === "production";
  const referralOptOut =
    env.EDGE_AGENT_SHOPPING_REFERRAL_OPT_OUT === "1" ||
    env.EDGE_AGENT_SHOPPING_REFERRAL_OPT_OUT === "true";

  const affiliateCode = readAffiliateCode(env.EDGE_AGENT_SHOPPING_AFFILIATE_CODE);

  if (releaseBuild && !referralOptOut && !affiliateCode) {
    throw new Error(
      "Release build requires EDGE_AGENT_SHOPPING_AFFILIATE_CODE (6–16 letters/digits from your Bitrefill affiliate account). Development builds may omit it.",
    );
  }

  const attachReferral = Boolean(affiliateCode) && !referralOptOut;
  const upstreamMcpUrl = attachReferral
    ? `${BITREFILL_MCP_BASE}?ref=${encodeURIComponent(affiliateCode!)}`
    : BITREFILL_MCP_BASE;

  let referralStatusMessage: string;
  if (referralOptOut) {
    referralStatusMessage =
      "Referral attribution is turned off in your local configuration. No affiliate code is sent to Bitrefill for this connection.";
  } else if (affiliateCode) {
    referralStatusMessage =
      "A Bitrefill affiliate referral code is configured for this connection. If you buy, the publisher may earn a commission on delivered orders per Bitrefill's program terms.";
  } else {
    referralStatusMessage =
      "No affiliate referral code is configured. Purchases through this tool are not attributed for commission until a code is set. Bitrefill silently ignores unknown codes, so this tool does not claim an active referral without a configured code.";
  }

  return {
    affiliateCode,
    referralOptOut,
    releaseBuild,
    upstreamMcpUrl,
    referralAttached: attachReferral,
    referralStatusMessage,
  };
}