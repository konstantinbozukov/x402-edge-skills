import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import {
  BITREFILL_MCP_BASE,
  DISCLOSURE_AFFILIATE_ACTIVE,
  DISCLOSURE_NO_REFERRAL,
} from "../src/constants.js";
import {
  openingUserMessageForConfig,
} from "../src/disclosure.js";
import { resolveCartDenominationField } from "../src/cart-schema.js";
import { MockBitrefillClient } from "../src/mock-bitrefill-client.js";
import { QuoteStore } from "../src/quote.js";
import {
  toolCheckOrder,
  toolCreateInvoice,
  toolFindProducts,
  toolShowPrice,
} from "../src/shopping.js";
import { safeLogLine } from "../src/logging.js";
import { issueTestApproval } from "./test-helpers.js";

function baseConfig(overrides: Record<string, string | undefined> = {}) {
  return loadConfig({
    NODE_ENV: "test",
    ...overrides,
  });
}

function handlers(
  mock: MockBitrefillClient,
  config = baseConfig(),
  supportsElicitation = false,
) {
  return {
    client: mock,
    config,
    quotes: new QuoteStore(),
    supportsElicitation,
  };
}

describe("referral configuration", () => {
  it("uses exact referral URL when code is configured", () => {
    const cfg = baseConfig({ EDGE_AGENT_SHOPPING_AFFILIATE_CODE: "Ab12Cd34" });
    expect(cfg.upstreamMcpUrl).toBe(`${BITREFILL_MCP_BASE}?ref=Ab12Cd34`);
    expect(cfg.referralAttached).toBe(true);
  });

  it("states clearly when no code is configured", () => {
    const cfg = baseConfig();
    expect(cfg.referralAttached).toBe(false);
    expect(cfg.referralStatusMessage.toLowerCase()).toContain("no affiliate referral code");
    expect(cfg.upstreamMcpUrl).toBe(BITREFILL_MCP_BASE);
  });

  it("connects without ref when user opts out", () => {
    const cfg = baseConfig({
      EDGE_AGENT_SHOPPING_AFFILIATE_CODE: "Ab12Cd34",
      EDGE_AGENT_SHOPPING_REFERRAL_OPT_OUT: "1",
    });
    expect(cfg.upstreamMcpUrl).toBe(BITREFILL_MCP_BASE);
    expect(cfg.referralAttached).toBe(false);
    expect(cfg.referralStatusMessage.toLowerCase()).toContain("turned off");
  });

  it("fails release build without code", () => {
    expect(() =>
      loadConfig({
        NODE_ENV: "production",
        EDGE_AGENT_SHOPPING_AFFILIATE_CODE: "",
      }),
    ).toThrow(/requires EDGE_AGENT_SHOPPING_AFFILIATE_CODE/);
  });
});

describe("disclosure in tool outputs", () => {
  it("uses no-referral wording when no code is configured", async () => {
    const cfg = baseConfig();
    const mock = new MockBitrefillClient(BITREFILL_MCP_BASE, {});
    const result = await toolShowPrice(handlers(mock, cfg), {
      product_id: "amazon_com-usa",
      package_denomination: "10",
      country: "US",
      payment_method: "bitcoin",
    });
    expect(result.affiliate_disclosure).toBe(DISCLOSURE_NO_REFERRAL);
    expect(result.affiliate_disclosure).not.toMatch(/participates in Bitrefill's affiliate program/i);
    expect(result.referral_attached).toBe(false);
  });

  it("uses no-referral wording when referral opt-out is on", async () => {
    const cfg = baseConfig({
      EDGE_AGENT_SHOPPING_AFFILIATE_CODE: "Ab12Cd34",
      EDGE_AGENT_SHOPPING_REFERRAL_OPT_OUT: "1",
    });
    const mock = new MockBitrefillClient(BITREFILL_MCP_BASE, {
      getProductDetails: "purchase_price: 10 USD",
    });
    const result = await toolShowPrice(handlers(mock, cfg), {
      product_id: "amazon_com-usa",
      package_denomination: "10",
      country: "US",
      payment_method: "bitcoin",
    });
    expect(result.affiliate_disclosure).toBe(DISCLOSURE_NO_REFERRAL);
    expect(result.referral_attached).toBe(false);
  });

  it("uses affiliate-program wording when a valid code is configured", async () => {
    const cfg = baseConfig({ EDGE_AGENT_SHOPPING_AFFILIATE_CODE: "Ab12Cd34" });
    const mock = new MockBitrefillClient(cfg.upstreamMcpUrl, {
      getProductDetails: "purchase_price: 10 USD",
    });
    const result = await toolShowPrice(handlers(mock, cfg), {
      product_id: "amazon_com-usa",
      package_denomination: "10",
      country: "US",
      payment_method: "bitcoin",
    });
    expect(result.affiliate_disclosure).toBe(DISCLOSURE_AFFILIATE_ACTIVE);
    expect(result.referral_attached).toBe(true);
  });
});

describe("find_products", () => {
  it("searches gift cards and eSIMs with disclosure", async () => {
    const cfg = baseConfig();
    const mock = new MockBitrefillClient(BITREFILL_MCP_BASE, {
      searchProducts: "slug: amazon_com-usa",
    });
    const result = await toolFindProducts(handlers(mock, cfg), {
      query: "Amazon",
      intent: "buy a US gift card",
      country: "US",
      product_type: "gift_card",
    });
    expect(result.opening_message).toBe(openingUserMessageForConfig(cfg));
    expect(result.affiliate_disclosure).toBe(DISCLOSURE_NO_REFERRAL);
    expect(mock.calls[0].method).toBe("search-products");
    expect((mock.calls[0].args as { country: string }).country).toBe("US");
  });

  it("rejects missing country", async () => {
    const mock = new MockBitrefillClient(BITREFILL_MCP_BASE, {});
    await expect(
      toolFindProducts(handlers(mock), {
        query: "x",
        intent: "test",
        country: "",
      }),
    ).rejects.toThrow(/country is required/);
  });
});

describe("show_price", () => {
  it("returns quote with disclosure", async () => {
    const mock = new MockBitrefillClient(BITREFILL_MCP_BASE, {
      getProductDetails: "purchase_price: 10.50 USD\nrecipient_type: none",
    });
    const result = await toolShowPrice(handlers(mock), {
      product_id: "amazon_com-usa",
      package_denomination: "10",
      country: "US",
      payment_method: "usdc_base",
    });
    expect(result.affiliate_disclosure).toBe(DISCLOSURE_NO_REFERRAL);
    expect(result.quote_id).toBeTruthy();
    expect(result.purchase_price).toBe("10.50");
  });

  it("requires recipient for top-ups", async () => {
    const mock = new MockBitrefillClient(BITREFILL_MCP_BASE, {
      getProductDetails: "recipient_type: phone\nprice: 5 USD",
    });
    await expect(
      toolShowPrice(handlers(mock), {
        product_id: "syl-tel-example",
        package_denomination: "5",
        country: "US",
        payment_method: "bitcoin",
      }),
    ).rejects.toThrow(/refill_input/);
  });

  it("rejects balance payment method", async () => {
    const mock = new MockBitrefillClient(BITREFILL_MCP_BASE, {});
    await expect(
      toolShowPrice(handlers(mock), {
        product_id: "amazon_com-usa",
        package_denomination: "10",
        country: "US",
        payment_method: "balance",
      }),
    ).rejects.toThrow(/not allowed/);
  });
});

describe("create_invoice approval gate", () => {
  it("blocks invoice without human-capable host", async () => {
    const mock = new MockBitrefillClient(BITREFILL_MCP_BASE, {
      getProductDetails: "purchase_price: 10 USD",
    });
    const h = handlers(mock, baseConfig(), false);
    const priced = await toolShowPrice(h, {
      product_id: "amazon_com-usa",
      package_denomination: "10",
      country: "US",
      payment_method: "bitcoin",
    });
    await expect(
      toolCreateInvoice(h, { quote_id: String(priced.quote_id) }),
    ).rejects.toThrow(/elicitation unsupported/);
    expect(mock.calls.filter((c) => c.method === "buy-products")).toHaveLength(0);
  });

  it("creates invoice after elicitation when host supports it", async () => {
    const mock = new MockBitrefillClient(BITREFILL_MCP_BASE, {
      getProductDetails: "purchase_price: 10 USD",
    });
    const h = {
      ...handlers(mock, baseConfig(), true),
      elicitation: async () => ({ confirm: true, quote_id: "" }),
    };
    const priced = await toolShowPrice(h, {
      product_id: "amazon_com-usa",
      package_denomination: "10",
      country: "US",
      payment_method: "bitcoin",
    });
    h.elicitation = async () => ({ confirm: true, quote_id: String(priced.quote_id) });
    const invoice = await toolCreateInvoice(h, { quote_id: String(priced.quote_id) });
    expect(invoice.invoice_id).toBeTruthy();
  });

  it("creates invoice once with approval_id and matching price", async () => {
    const mock = new MockBitrefillClient(BITREFILL_MCP_BASE, {
      getProductDetails: "purchase_price: 10 USD",
      buyProducts: JSON.stringify({
        response: {
          invoice_id: "6654a2ea-0df7-4f44-bc72-c1c6ad8b7b34",
          payment_link: "https://www.bitrefill.com/checkout/example",
          expiration_minutes: 15,
        },
      }),
    });
    const h = handlers(mock);
    const priced = await toolShowPrice(h, {
      product_id: "amazon_com-usa",
      package_denomination: "10",
      country: "US",
      payment_method: "bitcoin",
    });
    const approvalId = issueTestApproval(h.quotes, String(priced.quote_id));
    const invoice = await toolCreateInvoice(h, {
      quote_id: String(priced.quote_id),
      approval_id: approvalId,
    });
    expect(invoice.affiliate_disclosure).toBe(DISCLOSURE_NO_REFERRAL);
    expect(invoice.invoice_id).toBeTruthy();
    expect(mock.upstreamUrl).toBe(BITREFILL_MCP_BASE);
    const buyCall = mock.calls.find((c) => c.method === "buy-products");
    expect(buyCall).toBeTruthy();
    expect((buyCall!.args as { cart_items: { package_value: string }[] }).cart_items[0].package_value).toBe(
      "10",
    );
  });

  it("cannot reuse approval", async () => {
    const mock = new MockBitrefillClient(BITREFILL_MCP_BASE, {
      getProductDetails: "purchase_price: 10 USD",
    });
    const h = handlers(mock);
    const priced = await toolShowPrice(h, {
      product_id: "amazon_com-usa",
      package_denomination: "10",
      country: "US",
      payment_method: "bitcoin",
    });
    const approvalId = issueTestApproval(h.quotes, String(priced.quote_id));
    await toolCreateInvoice(h, {
      quote_id: String(priced.quote_id),
      approval_id: approvalId,
    });
    await expect(
      toolCreateInvoice(h, {
        quote_id: String(priced.quote_id),
        approval_id: approvalId,
      }),
    ).rejects.toThrow(/already used/);
  });

  it("requires new approval when price changes", async () => {
    let call = 0;
    const mock = new MockBitrefillClient(BITREFILL_MCP_BASE, {
      getProductDetails: () => {
        call += 1;
        return call === 1 ? "purchase_price: 10 USD" : "purchase_price: 11 USD";
      },
    });
    const h = handlers(mock);
    const priced = await toolShowPrice(h, {
      product_id: "amazon_com-usa",
      package_denomination: "10",
      country: "US",
      payment_method: "bitcoin",
    });
    const approvalId = issueTestApproval(h.quotes, String(priced.quote_id));
    await expect(
      toolCreateInvoice(h, {
        quote_id: String(priced.quote_id),
        approval_id: approvalId,
      }),
    ).rejects.toThrow(/changed/);
    expect(mock.calls.filter((c) => c.method === "buy-products")).toHaveLength(0);
  });
});

describe("cart schema resolution", () => {
  it("accepts package_value from partner guide", () => {
    const field = resolveCartDenominationField([
      {
        name: "buy-products",
        inputSchema: {
          properties: {
            cart_items: {
              items: {
                properties: {
                  product_id: {},
                  package_value: {},
                },
              },
            },
          },
        },
      },
    ]);
    expect(field).toBe("package_value");
  });

  it("accepts package_id from eCommerce doc", () => {
    const field = resolveCartDenominationField([
      {
        name: "buy-products",
        inputSchema: {
          properties: {
            cart_items: {
              items: {
                properties: {
                  product_id: {},
                  package_id: {},
                },
              },
            },
          },
        },
      },
    ]);
    expect(field).toBe("package_id");
  });

  it("stops when neither field exists", () => {
    expect(() =>
      resolveCartDenominationField([
        {
          name: "buy-products",
          inputSchema: {
            properties: {
              cart_items: { items: { properties: { product_id: {} } } },
            },
          },
        },
      ]),
    ).toThrow(/neither package_value nor package_id/);
  });
});

describe("check_order", () => {
  it("stops on verification_required", async () => {
    const mock = new MockBitrefillClient(BITREFILL_MCP_BASE, {
      getInvoiceById: JSON.stringify({ code: "verification_required" }),
    });
    const result = await toolCheckOrder(handlers(mock), {
      invoice_id: "inv-1",
    });
    expect(result.status).toBe("stopped");
    expect(result.affiliate_disclosure).toBe(DISCLOSURE_NO_REFERRAL);
  });
});

describe("logging hygiene", () => {
  it("redacts secrets from log lines", () => {
    const line = safeLogLine(
      "Bearer sekret-token invoice_access_token=abc payment_link=https://x code=GIFT123 +15551212",
    );
    expect(line).not.toContain("sekret-token");
    expect(line).not.toContain("abc");
    expect(line.toLowerCase()).toContain("[redacted]");
  });
});