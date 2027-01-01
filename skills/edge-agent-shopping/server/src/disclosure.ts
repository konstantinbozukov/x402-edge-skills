import type { ShoppingConfig } from "./config.js";

export const INDEPENDENCE_NOTICE =
  "This tool is independent of Bitrefill. It is not an official Bitrefill product, reseller, or approved partner listing.";

/** Shown when no referral is sent (missing code or local opt-out). */
export const DISCLOSURE_NO_REFERRAL =
  "This tool is independent of Bitrefill. No affiliate referral is attached to this connection, and the publisher does not earn a commission on purchases made through it. You buy directly from Bitrefill at Bitrefill's price.";

/** Shown only when a valid affiliate code is configured and referral is not opted out. */
export const DISCLOSURE_AFFILIATE_ACTIVE =
  "Affiliate disclosure: Konstantin Bozukov, the publisher of this tool, participates in Bitrefill's affiliate program and may earn a commission on purchases made through it. You buy directly from Bitrefill at Bitrefill's price.";

export function affiliateDisclosureForConfig(
  config: Pick<ShoppingConfig, "referralAttached">,
): string {
  return config.referralAttached ? DISCLOSURE_AFFILIATE_ACTIVE : DISCLOSURE_NO_REFERRAL;
}

export function openingUserMessageForConfig(config: ShoppingConfig): string {
  let message = `${INDEPENDENCE_NOTICE} ${affiliateDisclosureForConfig(config)}`;
  if (config.referralOptOut && config.affiliateCode) {
    message +=
      " Referral attribution is disabled in your local configuration (EDGE_AGENT_SHOPPING_REFERRAL_OPT_OUT).";
  }
  return message;
}

export function toolListingDisclosureNote(config: ShoppingConfig): string {
  return config.referralAttached
    ? "Independent wrapper. Tool results include affiliate-program disclosure because a referral code is configured."
    : "Independent wrapper. Tool results state that no referral is attached and no commission is earned.";
}