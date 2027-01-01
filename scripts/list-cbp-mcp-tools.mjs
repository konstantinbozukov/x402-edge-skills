#!/usr/bin/env node
/**
 * List tools from @konstantinbozukov/check-before-pay stdio MCP (MCP SDK framing).
 * Run from edge-signals-kits/check-before-pay after npm install, or with NODE_PATH.
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const serverJs = process.env.CBP_MCP_SERVER;
const transport = new StdioClientTransport(
  serverJs
    ? { command: process.execPath, args: [serverJs], env: process.env }
    : {
        command: "npx",
        args: [
          "-y",
          "--package=@konstantinbozukov/check-before-pay@0.1.0",
          "check-before-pay-mcp",
        ],
        env: process.env,
      },
);

const client = new Client({ name: "plugin-test", version: "1.0.0" }, { capabilities: {} });
await client.connect(transport);
const { tools } = await client.listTools();
for (const t of tools) console.log(t.name);
if (!tools.some((t) => t.name === "check_before_you_pay")) {
  console.error("check_before_you_pay not in tools/list");
  process.exit(1);
}
console.log("PASS: MCP exposes check_before_you_pay");
await client.close();