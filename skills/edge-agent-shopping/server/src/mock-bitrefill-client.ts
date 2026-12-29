import type { BitrefillClient, BuyProductsArgs, GetInvoiceArgs, GetProductDetailsArgs, SearchProductsArgs } from "./bitrefill-client.js";
import type { ToolSchema } from "./cart-schema.js";

export interface MockResponses {
  tools?: ToolSchema[];
  searchProducts?: string;
  getProductDetails?: string | ((args: GetProductDetailsArgs) => string);
  buyProducts?: string;
  getInvoiceById?: string;
}

export class MockBitrefillClient implements BitrefillClient {
  calls: { method: string; args: unknown }[] = [];

  constructor(
    public readonly upstreamUrl: string,
    private readonly responses: MockResponses,
  ) {}

  async listTools(): Promise<ToolSchema[]> {
    this.calls.push({ method: "tools/list", args: {} });
    return (
      this.responses.tools ?? [
        {
          name: "buy-products",
          inputSchema: {
            properties: {
              cart_items: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    product_id: { type: "string" },
                    package_value: { type: "string" },
                    refill_input: { type: "string" },
                  },
                  required: ["product_id", "package_value"],
                },
              },
            },
          },
        },
      ]
    );
  }

  searchProducts(args: SearchProductsArgs): Promise<string> {
    this.calls.push({ method: "search-products", args });
    return Promise.resolve(this.responses.searchProducts ?? "products[1]{slug name}:");
  }

  getProductDetails(args: GetProductDetailsArgs): Promise<string> {
    this.calls.push({ method: "get-product-details", args });
    const resp = this.responses.getProductDetails;
    if (typeof resp === "function") return Promise.resolve(resp(args));
    return Promise.resolve(resp ?? `product_id: ${args.product_id}\nprice: 10 USD`);
  }

  buyProducts(args: BuyProductsArgs): Promise<string> {
    this.calls.push({ method: "buy-products", args });
    return Promise.resolve(
      this.responses.buyProducts ??
        JSON.stringify({
          response: {
            invoice_id: "inv-test",
            payment_link: "https://bitrefill.com/pay/example",
            expiration_minutes: 15,
          },
        }),
    );
  }

  getInvoiceById(args: GetInvoiceArgs): Promise<string> {
    this.calls.push({ method: "get-invoice-by-id", args });
    return Promise.resolve(
      this.responses.getInvoiceById ??
        JSON.stringify({ invoice_status: "unpaid" }),
    );
  }
}