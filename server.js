#!/usr/bin/env node
/**
 * MCP server for Claude Code (stdio). It talks to the Figma plugin in ./plugin
 * over a WebSocket that only listens on this computer.
 *
 * stdout carries the MCP protocol, so nothing here may use console.log.
 */
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';

const HOST = '127.0.0.1';
// Each Claude session that uses Figma takes one port. Keep this list in sync
// with plugin/manifest.json and plugin/ui.html.
const PORTS = [39410, 39411, 39412, 39413, 39414];
// Figma plugin windows have the opaque origin "null". Web pages are refused.
const ALLOWED_ORIGINS = ['null', 'https://www.figma.com'];
const JOIN_TIMEOUT_MS = 20_000;
const DEFAULT_TIMEOUT_SECONDS = 60;

const KICKOFF = readFileSync(new URL('./KICKOFF.md', import.meta.url), 'utf8');
// The bridge's default working style and build values. Users can edit them; a missing or blank file turns that part off.
const readOptional = (file) => {
  const url = new URL(file, import.meta.url);
  return existsSync(url) ? readFileSync(url, 'utf8').trim() : '';
};
const WORKING_STYLE = readOptional('./working-style.md');
const BUILD_DEFAULTS = readOptional('./build-defaults.md');

const plugins = new Map(); // channel -> { socket, fileName }
const pending = new Map(); // request id -> { socket, resolve, reject, timer }
let listening = null;
let joinedChannel = null;

/* ---------- WebSocket side ---------- */

function listenOn(port) {
  return new Promise((resolve, reject) => {
    const wss = new WebSocketServer({
      host: HOST,
      port,
      verifyClient: ({ origin }) => ALLOWED_ORIGINS.includes(origin),
    });
    wss.once('error', reject);
    wss.once('listening', () => {
      wss.off('error', reject);
      wss.on('error', (error) => console.error('[figma-bridge]', error.message));
      wss.on('connection', handleConnection);
      resolve(port);
    });
  });
}

async function openFirstFreePort() {
  for (const port of PORTS) {
    try {
      return await listenOn(port);
    } catch (error) {
      if (error.code !== 'EADDRINUSE') throw error;
    }
  }
  throw new Error(
    `Ports ${PORTS[0]}-${PORTS.at(-1)} are all in use. Close a Claude session that is using Figma and try again.`,
  );
}

/** Opens the port on first use, so idle Claude sessions do not take one. */
function ensureListening() {
  listening ??= openFirstFreePort().catch((error) => {
    listening = null;
    throw error;
  });
  return listening;
}

function handleConnection(socket) {
  let channel = null;

  socket.on('message', (data) => {
    let message;
    try {
      message = JSON.parse(data.toString());
    } catch {
      return;
    }

    if (message.type === 'hello' && !channel) {
      if (typeof message.channel !== 'string' || plugins.has(message.channel)) {
        socket.close();
        return;
      }
      channel = message.channel;
      plugins.set(channel, { socket, fileName: message.fileName });
      return;
    }

    const request = pending.get(message.id);
    if (!request || request.socket !== socket) return;
    settle(message.id);
    if (message.error) request.reject(new Error(message.error));
    else request.resolve(message.result);
  });

  socket.on('close', () => {
    if (channel) plugins.delete(channel);
    for (const [id, request] of pending) {
      if (request.socket !== socket) continue;
      settle(id);
      request.reject(
        new Error('The Figma plugin disconnected before answering. Check the file: the script may have made changes.'),
      );
    }
  });

  socket.on('error', (error) => console.error('[figma-bridge]', error.message));
}

function settle(id) {
  clearTimeout(pending.get(id).timer);
  pending.delete(id);
}

function sendToPlugin(command, params = {}, timeoutSeconds = DEFAULT_TIMEOUT_SECONDS) {
  if (!joinedChannel) {
    throw new Error('Not connected. Ask for the channel id shown in the Figma plugin, then call join_channel.');
  }
  const plugin = plugins.get(joinedChannel);
  if (plugin?.socket.readyState !== WebSocket.OPEN) {
    throw new Error(
      `The plugin on channel "${joinedChannel}" is not connected. If it was reopened it has a new channel id: call join_channel with it.`,
    );
  }

  return new Promise((resolve, reject) => {
    const id = randomUUID();
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(
        new Error(`No answer from Figma after ${timeoutSeconds}s. The script may still be running: check the file before retrying.`),
      );
    }, timeoutSeconds * 1000);
    pending.set(id, { socket: plugin.socket, resolve, reject, timer });
    plugin.socket.send(JSON.stringify({ id, command, params, timeoutSeconds }));
  });
}

// Read-only: how much is in the file, to spot a brand-new one.
const FILE_CONTENTS_SCRIPT = `
  const variables = await figma.variables.getLocalVariablesAsync();
  return {
    pages: figma.root.children.length,
    layers: figma.root.children.reduce((total, page) => total + page.children.length, 0),
    variables: variables.length,
    textStyles: (await figma.getLocalTextStylesAsync()).length,
  };`;

async function joinChannel(channel) {
  await ensureListening();
  const deadline = Date.now() + JOIN_TIMEOUT_MS;
  while (!plugins.has(channel)) {
    if (Date.now() > deadline) {
      throw new Error(
        `No plugin found on channel "${channel}". Check the id, and that Figma is in front with the Claude Bridge plugin open.`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  joinedChannel = channel;
  const result = { channel, file: plugins.get(channel).fileName };
  try {
    const { result: contents } = await sendToPlugin('run_script', { code: FILE_CONTENTS_SCRIPT }, 15);
    result.contents = contents;
    if (contents.variables === 0 && contents.layers === 0) {
      result.note = 'This file looks new. Offer the new file kickoff checklist before building anything.';
    }
  } catch {
    // The file summary is a convenience; joining still worked.
  }
  return result;
}

/* ---------- MCP side ---------- */

const server = new McpServer(
  { name: 'figma-bridge', version: '1.0.0' },
  {
    instructions: [
      "Runs Figma plugin API scripts in the user's open Figma file.",
      'Start with join_channel, using the channel id shown in the "Claude Bridge" plugin window.',
      'Bring up the new file kickoff checklist below on your own, without waiting to be asked, whenever a new project or design file starts:',
      'when the user mentions starting a new design, template or project, or when join_channel reports that the file looks new.',
      'Offer it in a sentence and begin with step 1. Skip it for files that already have foundations unless the user asks.',
    ].join(' ') + '\n\n' + KICKOFF + (WORKING_STYLE
      ? '\n\nBuild with the working style below in every file unless the user says otherwise.\n\n' + WORKING_STYLE
      : '') + (BUILD_DEFAULTS
      ? '\n\nUse the build defaults below in the kickoff: fill in any value the user does not give, and mark them as defaults in the setup summary.\n\n' + BUILD_DEFAULTS
      : ''),
  },
);

const asText = (value) => ({
  content: [{ type: 'text', text: JSON.stringify(value, null, 2) }],
});

server.registerTool(
  'join_channel',
  {
    description: 'Connect to the Figma file whose plugin window shows this channel id. Returns the file name and a count of its pages, top-level layers, variables and text styles.',
    inputSchema: { channel: z.string().trim().min(1).describe('Channel id shown in the plugin window') },
  },
  async ({ channel }) => asText(await joinChannel(channel.toLowerCase())),
);

server.registerTool(
  'run_script',
  {
    description: [
      'Run JavaScript in the open Figma file with the full Figma plugin API (global `figma`).',
      'The code is the body of an async function: use await, and `return` a JSON-friendly value.',
      'Returns { result, changes }. If it fails part-way, earlier changes stay in the file and are listed in the error.',
      'Keep each script to a reasonable batch and split large jobs into several calls: a script that passes its time limit keeps running in Figma and cannot be stopped from here.',
      'Pages load dynamically, so use async calls: getNodeByIdAsync, setCurrentPageAsync, getLocalVariablesAsync, setTextStyleIdAsync.',
      'Load fonts with figma.loadFontAsync before editing text. Append a node to an auto layout parent before setting layoutSizing to FILL.',
      'Helpers on `bridge`: find(path) and findAll(path) by layer name, with steps joined by " > " (first step may be a page) or an id;',
      'await variable(name, collection?); await textStyle(name); await bind(node, field, variable) where field is fill, stroke, padding, radius or any bindable property;',
      'await layout(node, { dir: "row"|"column", gap, padding, align, crossAlign, wrap, width, height }) where numbers are set and strings are variable names, and width/height take "fill", "hug" or a number;',
      'await describe(node, depth) returns a compact outline.',
    ].join(' '),
    inputSchema: {
      code: z.string().min(1).describe('Body of an async function'),
      timeout_seconds: z.number().min(1).max(300).default(DEFAULT_TIMEOUT_SECONDS),
    },
  },
  async ({ code, timeout_seconds }) => asText(await sendToPlugin('run_script', { code }, timeout_seconds)),
);

server.registerTool(
  'get_selection',
  {
    description: 'List the layers currently selected in Figma, and the current page.',
    annotations: { readOnlyHint: true },
  },
  async () => asText(await sendToPlugin('get_selection')),
);

server.registerTool(
  'get_node',
  {
    description: 'Read one layer in Figma REST API format. Children deeper than `depth` are reduced to id, name and type.',
    inputSchema: {
      node_id: z.string().min(1).describe('For example "12:34"'),
      depth: z.number().int().min(0).max(20).default(2),
    },
    annotations: { readOnlyHint: true },
  },
  async ({ node_id, depth }) => asText(await sendToPlugin('get_node', { nodeId: node_id, depth })),
);

server.registerTool(
  'export_node_image',
  {
    description: 'Export one layer as a PNG to check it visually. The longest side is limited to max_size pixels.',
    inputSchema: {
      node_id: z.string().min(1),
      max_size: z.number().int().min(64).max(4096).default(1600),
    },
    annotations: { readOnlyHint: true },
  },
  async ({ node_id, max_size }) => {
    const data = await sendToPlugin('export_node_image', { nodeId: node_id, maxSize: max_size });
    return { content: [{ type: 'image', data, mimeType: 'image/png' }] };
  },
);

server.registerPrompt(
  'new_file_kickoff',
  { description: 'Checklist for starting a new design file: collect the setup, get approval, then build the foundations.' },
  () => ({ messages: [{ role: 'user', content: { type: 'text', text: KICKOFF } }] }),
);

// Quit with the Claude session, otherwise the open port keeps this running.
process.stdin.on('end', () => process.exit(0));
process.stdin.on('close', () => process.exit(0));

await server.connect(new StdioServerTransport());
