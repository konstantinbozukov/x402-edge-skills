/**
 * Bitrefill docs disagree on the cart denomination field name:
 * - Partner guide: cart_items[].package_value
 * - eCommerce MCP page: cart_items[].package_id (value only, not full package id)
 * Resolve from live tools/list buy-products input schema.
 */
export type CartDenominationField = "package_value" | "package_id";

export interface ToolSchema {
  name: string;
  inputSchema?: {
    properties?: Record<string, unknown>;
    $defs?: Record<string, unknown>;
  };
}

function cartItemsSchema(tool: ToolSchema): Record<string, unknown> | null {
  const props = tool.inputSchema?.properties;
  if (!props || typeof props.cart_items !== "object" || !props.cart_items) {
    return null;
  }
  const cartItems = props.cart_items as Record<string, unknown>;
  const items = cartItems.items as Record<string, unknown> | undefined;
  if (!items?.properties) return null;
  return items.properties as Record<string, unknown>;
}

export function resolveCartDenominationField(
  tools: ToolSchema[],
): CartDenominationField {
  const buy = tools.find((t) => t.name === "buy-products");
  if (!buy) {
    throw new Error(
      "Bitrefill MCP tools/list did not include buy-products. Cannot determine cart denomination field.",
    );
  }
  const itemProps = cartItemsSchema(buy);
  if (!itemProps) {
    throw new Error(
      "buy-products schema is missing cart_items item properties. Cannot determine package field name.",
    );
  }
  const hasPackageValue = "package_value" in itemProps;
  const hasPackageId = "package_id" in itemProps;
  if (hasPackageValue && !hasPackageId) return "package_value";
  if (hasPackageId && !hasPackageValue) return "package_id";
  if (hasPackageValue && hasPackageId) {
    // Prefer partner guide field when both exist.
    return "package_value";
  }
  throw new Error(
    "buy-products cart_items schema matches neither package_value nor package_id. Refusing to purchase until Bitrefill documents the field.",
  );
}

export function buildCartItem(
  field: CartDenominationField,
  productId: string,
  packageDenomination: string,
  refillInput?: string,
): Record<string, string> {
  const item: Record<string, string> = { product_id: productId };
  item[field] = packageDenomination;
  if (refillInput) item.refill_input = refillInput;
  return item;
}