#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { version } from "../package.json" with { type: "json" };
import { SITE_URL } from "./catalog";
import { generalHelp, runCommand } from "./cli";
import { createServer } from "./server";

const file = fileURLToPath(import.meta.url);
/** npx, pnpm dlx and bunx unpack into a cache that is cleaned later, so settings must not point there. */
const temporary = /[\\/](?:_npx|dlx[^\\/]*|bunx-[^\\/]*)[\\/]/.test(file);
const installed = /[\\/]node_modules[\\/]/.test(file);
const program = temporary || process.env.npm_command === "exec" ? "npx color-xima" : installed ? "color-xima" : `node "${file}"`;

function clientConfig(): string {
	const npx = ["-y", "color-xima", "mcp"];
	const server = !temporary
		? // Full paths on purpose: desktop apps often start without the shell's PATH and cannot find `node`.
			{ command: process.execPath, args: [file] }
		: // On Windows npx is a .cmd file, which apps can only start through cmd.
			process.platform === "win32"
			? { command: "cmd", args: ["/c", "npx", ...npx] }
			: { command: "npx", args: npx };
	return JSON.stringify({ mcpServers: { "color-xima": server } }, null, 2);
}

const start = temporary ? "npx -y color-xima mcp" : `node "${file}"`;
const CONNECT = `The MCP server gives the same colors to your editor or AI app, which starts it by itself. To connect it:
  Claude Code      claude mcp add -s user color-xima -- ${start}
  Codex            codex mcp add color-xima -- ${start}
  Everything else  run ${program} --config and paste the result into the app's MCP settings
Guide: ${SITE_URL}/mcp/`;

function startServer() {
	// stdout belongs to the protocol; anything for people goes to stderr.
	serveStdio(createServer, { onerror: (error) => console.error(`[color-xima] ${error.message}`) });
}

// `gradients blue | head -1` closes the pipe early, and that is not an error.
process.stdout.on("error", (error: NodeJS.ErrnoException) => {
	if (error.code !== "EPIPE") throw error;
	process.exit();
});

const [name, ...rest] = process.argv.slice(2);

if (process.argv.includes("--config")) {
	console.log(clientConfig());
} else if (name === "--version" || name === "-v") {
	console.log(version);
} else if (name === "--help" || name === "-h" || (name === "help" && rest.length === 0)) {
	console.log(generalHelp(program, version, CONNECT));
} else if (name === "help") {
	process.exitCode = runCommand(rest[0], ["--help"], program);
} else if (name === "mcp") {
	if (rest.includes("--help") || rest.includes("-h")) {
		console.log(CONNECT);
	} else {
		if (process.stdin.isTTY) console.error(`The MCP server is running and waits for an AI app. Press Ctrl+C to stop it.\n\n${CONNECT}`);
		startServer();
	}
} else if (name === undefined && process.stdin.isTTY) {
	// A person ran it by hand; waiting silently for protocol messages would look like a hang.
	console.log(generalHelp(program, version, CONNECT));
} else if (name === undefined || (name.startsWith("-") && !process.stdin.isTTY)) {
	// Apps connected before there were commands start the file like this, and extra flags never mattered to them.
	startServer();
} else {
	process.exitCode = runCommand(name, rest, program);
}
