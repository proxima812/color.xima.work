#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import packageJson from "../package.json" with { type: "json" };
import { SITE_URL } from "./catalog";
import { createServer } from "./server";

/** Full paths on purpose: desktop apps often start without the shell's PATH and cannot find `node`. */
function clientConfig(): string {
	const server = { command: process.execPath, args: [fileURLToPath(import.meta.url)] };
	return JSON.stringify({ mcpServers: { "color-xima": server } }, null, 2);
}

const HELP = `color.xima MCP server ${packageJson.version}

Your editor or AI app starts this program by itself. To connect it:
  Claude Code      claude mcp add -s user color-xima -- node "${fileURLToPath(import.meta.url)}"
  Codex            codex mcp add color-xima -- node "${fileURLToPath(import.meta.url)}"
  Everything else  run this file with --config and paste the result into the app's MCP settings

Guide: ${SITE_URL}/mcp/`;

if (process.argv.includes("--config")) {
	console.log(clientConfig());
} else if (process.argv.includes("--version")) {
	console.log(packageJson.version);
} else if (process.argv.includes("--help") || process.stdin.isTTY) {
	// A person ran it by hand; waiting silently for protocol messages would look like a hang.
	console.log(HELP);
} else {
	// stdout belongs to the protocol; anything for people goes to stderr.
	serveStdio(createServer, { onerror: (error) => console.error(`[color-xima] ${error.message}`) });
}
