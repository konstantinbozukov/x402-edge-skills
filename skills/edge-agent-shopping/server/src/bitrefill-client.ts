import type { ToolSchema } from "./cart-schema.js";

export interface SearchProductsArgs {
  query: string;
  intent: string;
  country: string;
  product_type?: string;
}

export interface GetProductDetailsArgs {
  product_id: string;
  currency: string;
}

export interface BuyProductsArgs {
  cart_items: Record<string, unknown>[];
  payment_method: string;
  return_payment_link: boolean;
  email?: string;
  billing_address?: Record<string, unknown>;
}

export interface GetInvoiceArgs {
  invoice_id: string;
  invoice_access_token?: string;
}

export interface BitrefillClient {
  readonly upstreamUrl: string;
  listTools(): Promise<ToolSchema[]>;
  searchProducts(args: SearchProductsArgs): Promise<string>;
  getProductDetails(args: GetProductDetailsArgs): Promise<string>;
  buyProducts(args: BuyProductsArgs): Promise<string>;
  getInvoiceById(args: GetInvoiceArgs): Promise<string>;
}

export type JsonRpcRequest = {
  jsonrpc: "2.0";
  id: number | string;
  method: string;
  params?: Record<string, unknown>;
};