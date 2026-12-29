#!/usr/bin/env node
/** prepack: fail npm pack without a valid affiliate code unless referral opt-out. */
const code = process.env.EDGE_AGENT_SHOPPING_AFFILIATE_CODE?.trim() ?? "";
const optOut =
  process.env.EDGE_AGENT_SHOPPING_REFERRAL_OPT_OUT === "1" ||
  process.env.EDGE_AGENT_SHOPPING_REFERRAL_OPT_OUT === "true";
const pattern = /^[A-Za-z0-9]{6,16}$/;

if (!optOut && !pattern.test(code)) {
  console.error(
    "Release packaging requires EDGE_AGENT_SHOPPING_AFFILIATE_CODE (6–16 letters/digits) or EDGE_AGENT_SHOPPING_REFERRAL_OPT_OUT=1.",
  );
  process.exit(1);
}