#!/usr/bin/env node
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { createServer } from "./server";

// stdout belongs to the protocol; anything for people goes to stderr.
serveStdio(createServer, { onerror: (error) => console.error(`[color-xima] ${error.message}`) });
