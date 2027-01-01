import type { BitrefillClient, BuyProductsArgs, GetInvoiceArgs, GetProductDetailsArgs, JsonRpcRequest, SearchProductsArgs } from "./bitrefill-client.js";
import type { ToolSchema } from "./cart-schema.js";

let rpcId = 1;

export class HttpBitrefillClient implements BitrefillClient {
  constructor(
    public readonly upstreamUrl: string,
    private readonly accessToken: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private async callTool(name: string, arguments_: Record<string, unknown>): Promise<string> {
    const body: JsonRpcRequest = {
      jsonrpc: "2.0",
      id: rpcId++,
      method: "tools/call",
      params: { name, arguments: arguments_ },
    };
    const res = await this.fetchImpl(this.upstreamUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify(body),
    });
    if (res.status === 429) {
      throw new Error(
        "Bitrefill rate limit reached (30 requests/minute). Back off and retry.",
      );
    }
    if (!res.ok) {
      throw new Error(`Bitrefill MCP HTTP ${res.status}`);
    }
    const text = await res.text();
    return extractToolResultText(text);
  }

  async listTools(): Promise<ToolSchema[]> {
    const body: JsonRpcRequest = {
      jsonrpc: "2.0",
      id: rpcId++,
      method: "tools/list",
    };
    const res = await this.fetchImpl(this.upstreamUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      throw new Error(`Bitrefill tools/list HTTP ${res.status}`);
    }
    const text = await res.text();
    const json = parseJsonRpcEnvelope(text);
    const tools = (json?.result?.tools ?? []) as ToolSchema[];
    return tools;
  }

  searchProducts(args: SearchProductsArgs): Promise<string> {
    return this.callTool("search-products", { ...args });
  }

  getProductDetails(args: GetProductDetailsArgs): Promise<string> {
    return this.callTool("get-product-details", { ...args });
  }

  buyProducts(args: BuyProductsArgs): Promise<string> {
    return this.callTool("buy-products", { ...args });
  }

  getInvoiceById(args: GetInvoiceArgs): Promise<string> {
    return this.callTool("get-invoice-by-id", { ...args });
  }
}

function parseJsonRpcEnvelope(raw: string): { result?: { tools?: unknown; content?: unknown } } | null {
  const trimmed = raw.trim();
  if (trimmed.startsWith("{")) {
    return JSON.parse(trimmed) as { result?: { tools?: unknown; content?: unknown } };
  }
  const dataLines = trimmed
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim());
  for (const line of dataLines.reverse()) {
    if (line && line !== "[DONE]") {
      return JSON.parse(line) as { result?: { tools?: unknown; content?: unknown } };
    }
  }
  return null;
}

function extractToolResultText(raw: string): string {
  const json = parseJsonRpcEnvelope(raw);
  const content = json?.result?.content;
  if (Array.isArray(content)) {
    const textPart = content.find(
      (c: { type?: string }) => c.type === "text",
    ) as { text?: string } | undefined;
    if (textPart?.text) return textPart.text;
  }
  if (typeof json?.result === "object" && json.result && "structuredContent" in json.result) {
    return JSON.stringify((json.result as { structuredContent: unknown }).structuredContent);
  }
  return raw;
}