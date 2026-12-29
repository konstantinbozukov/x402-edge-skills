import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { loadConfig } from "./config.js";
import { toolListingDisclosureNote } from "./disclosure.js";
import { HttpBitrefillClient } from "./http-bitrefill-client.js";
import { logInfo } from "./logging.js";
import { QuoteStore } from "./quote.js";
import {
  toolCheckOrder,
  toolCreateInvoice,
  toolFindProducts,
  toolShowPrice,
  type ElicitationHandler,
  type ShoppingHandlers,
} from "./shopping.js";
import type { BitrefillClient } from "./bitrefill-client.js";

export interface CreateServerOptions {
  client?: BitrefillClient;
  config?: ReturnType<typeof loadConfig>;
  supportsElicitation?: boolean;
  elicitation?: ElicitationHandler;
}

export function createShoppingServer(options: CreateServerOptions = {}): Server {
  const config = options.config ?? loadConfig();
  const accessToken = process.env.BITREFILL_ACCESS_TOKEN?.trim();
  if (!options.client && !accessToken) {
    throw new Error(
      "BITREFILL_ACCESS_TOKEN is required. Sign in to Bitrefill via OAuth in your MCP OAuth flow and pass the access token to this wrapper (never commit or log it).",
    );
  }
  const client =
    options.client ??
    new HttpBitrefillClient(config.upstreamMcpUrl, accessToken!);

  const disclosureNote = toolListingDisclosureNote(config);
  const quotes = new QuoteStore();
  const handlers: ShoppingHandlers = {
    client,
    config,
    quotes,
    elicitation: options.elicitation,
    supportsElicitation: options.supportsElicitation ?? false,
  };

  const server = new Server(
    {
      name: "edge-agent-shopping",
      version: "0.1.0",
    },
    {
      capabilities: {
        tools: {},
        ...(options.supportsElicitation ? { elicitation: {} } : {}),
      },
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: "find_products",
        description: `Search Bitrefill gift cards, eSIMs, and phone top-ups. Requires country. ${disclosureNote}`,
        inputSchema: {
          type: "object",
          properties: {
            query: { type: "string" },
            intent: { type: "string", description: "User goal in plain language" },
            country: { type: "string", description: "ISO 3166-1 alpha-2 country" },
            product_type: { type: "string" },
          },
          required: ["query", "intent", "country"],
        },
      },
      {
        name: "show_price",
        description: `Get authoritative Bitrefill price for one package. Returns quote_id for approval. ${disclosureNote}`,
        inputSchema: {
          type: "object",
          properties: {
            product_id: { type: "string" },
            package_denomination: { type: "string" },
            country: { type: "string" },
            currency: { type: "string", default: "USD" },
            payment_method: { type: "string" },
            refill_input: { type: "string" },
          },
          required: [
            "product_id",
            "package_denomination",
            "country",
            "payment_method",
          ],
        },
      },
      {
        name: "create_invoice",
        description: `Create a Bitrefill invoice after human approval for the exact quote. Never pays on your behalf. ${disclosureNote}`,
        inputSchema: {
          type: "object",
          properties: {
            quote_id: { type: "string" },
            approval_id: {
              type: "string",
              description:
                "From human elicitation. Omit only when the host will prompt the buyer interactively.",
            },
            email: { type: "string" },
            billing_address: { type: "object" },
          },
          required: ["quote_id"],
        },
      },
      {
        name: "check_order",
        description: `Poll Bitrefill invoice status. Use sparingly (30 req/min). Stop on blocked/verification_required. ${disclosureNote}`,
        inputSchema: {
          type: "object",
          properties: {
            invoice_id: { type: "string" },
            invoice_access_token: { type: "string" },
          },
          required: ["invoice_id"],
        },
      },
    ],
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const name = request.params.name;
    const args = (request.params.arguments ?? {}) as Record<string, unknown>;

    try {
      let result: Record<string, unknown>;
      switch (name) {
        case "find_products":
          result = await toolFindProducts(handlers, {
            query: String(args.query),
            intent: String(args.intent),
            country: String(args.country),
            product_type: args.product_type ? String(args.product_type) : undefined,
          });
          break;
        case "show_price":
          result = await toolShowPrice(handlers, {
            product_id: String(args.product_id),
            package_denomination: String(args.package_denomination),
            country: String(args.country),
            currency: args.currency ? String(args.currency) : undefined,
            payment_method: String(args.payment_method),
            refill_input: args.refill_input ? String(args.refill_input) : undefined,
          });
          break;
        case "create_invoice":
          result = await toolCreateInvoice(handlers, {
            quote_id: String(args.quote_id),
            approval_id: args.approval_id ? String(args.approval_id) : undefined,
            email: args.email ? String(args.email) : undefined,
            billing_address: args.billing_address as Record<string, unknown> | undefined,
          });
          break;
        case "check_order":
          result = await toolCheckOrder(handlers, {
            invoice_id: String(args.invoice_id),
            invoice_access_token: args.invoice_access_token
              ? String(args.invoice_access_token)
              : undefined,
          });
          break;
        default:
          throw new Error(`Unknown tool: ${name}`);
      }
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logInfo(`tool error ${name}: ${message}`);
      return {
        content: [{ type: "text", text: JSON.stringify({ error: message }) }],
        isError: true,
      };
    }
  });

  return server;
}

export async function runStdioServer(options?: CreateServerOptions): Promise<void> {
  const config = (options?.config ?? loadConfig());
  logInfo(
    `edge-agent-shopping starting; referral_attached=${config.referralAttached}; upstream=${config.upstreamMcpUrl.split("?")[0]}`,
  );
  const server = createShoppingServer(options);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}