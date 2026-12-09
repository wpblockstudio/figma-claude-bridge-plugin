/**
 * End-to-end test without Figma: a real MCP client talks to server.js, and a
 * fake plugin window runs the real plugin/code.js against a stub of the API.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { WebSocket } from 'ws';

const path = (file) => fileURLToPath(new URL(`../${file}`, import.meta.url));
const manifest = JSON.parse(readFileSync(path('plugin/manifest.json'), 'utf8'));
const PORTS = manifest.networkAccess.devAllowedDomains.map((url) => Number(new URL(url).port));
const CHANNEL = 'testchan';

const client = new Client({ name: 'test', version: '1.0.0' });
const sockets = new Map();
let stopped = false;

const call = (name, args = {}) => client.callTool({ name, arguments: args });
const json = (result) => JSON.parse(result.content[0].text);

function startFakeFigma() {
  const page = { id: '0:1', name: 'Page 1', type: 'PAGE', selection: [] };
  const node = {
    id: '1:2', name: 'Hero', type: 'FRAME', x: 0, y: 0, width: 100, height: 50,
    remove() {},
    async exportAsync({ format }) {
      if (format === 'PNG') return new Uint8Array([1, 2, 3]);
      return { document: { id: '1:2', name: 'Hero', type: 'FRAME', children: [{ id: '1:3', name: 'Title', type: 'TEXT', fills: [] }] } };
    },
  };
  page.selection.push(node);
  const title = { id: '1:3', name: 'Title', type: 'TEXT', width: 80, height: 20, characters: 'Hello', textStyleId: 'S:1', fills: [], remove() {} };
  Object.assign(node, {
    children: [title],
    fills: [],
    boundVariables: {},
    layoutMode: 'NONE',
    setBoundVariable(field, value) { this.boundVariables[field] = { type: 'VARIABLE_ALIAS', id: value.id }; },
    findAll: (test) => [title].filter(test),
  });
  page.children = [node];
  page.findAll = (test) => [node, title].filter(test);
  const variables = [{ id: 'V:0', name: 'surface/page', variableCollectionId: 'C:1', valuesByMode: {}, scopes: [] }];
  let onChange;
  const figma = {
    mixed: Symbol('mixed'),
    root: { name: 'Test file', children: [page], findOne: (test) => [page, node, title].find(test), findAll: (test) => [page, node, title].filter(test) },
    currentPage: page,
    ui: {
      postMessage(message) {
        if (message.type === 'start') PORTS.forEach((port) => connect(port, message.fileName));
        else sockets.get(message.port)?.send(JSON.stringify(message.response));
      },
    },
    variables: {
      getLocalVariableCollectionsAsync: async () => [{ id: 'C:1', name: 'Color roles', modes: [] }],
      setBoundVariableForPaint: (paint, field, value) => ({ ...paint, boundVariables: { color: { type: 'VARIABLE_ALIAS', id: value.id } } }),
      getLocalVariablesAsync: async () => variables,
    },
    showUI() {},
    getLocalTextStylesAsync: async () => [{ id: 'S:1', name: 'Body/Small' }],
    commitUndo() {},
    loadAllPagesAsync: async () => {},
    on: (name, callback) => { onChange = callback; },
    getNodeByIdAsync: async (id) => (id === node.id ? node : null),
    base64Encode: (bytes) => Buffer.from(bytes).toString('base64'),
    touch: () => onChange({ documentChanges: [{ type: 'PROPERTY_CHANGE', id: node.id, node, properties: ['fills'] }] }),
    addVariable: () => variables.push({ id: 'V:1', name: 'brand/primary', valuesByMode: {}, scopes: [] }),
  };

  function connect(port, fileName) {
    if (stopped) return;
    const socket = new WebSocket(`ws://localhost:${port}`, { origin: 'null' });
    socket.on('open', () => {
      sockets.set(port, socket);
      socket.send(JSON.stringify({ type: 'hello', channel: CHANNEL, fileName }));
    });
    socket.on('message', (data) => figma.ui.onmessage({ port, request: JSON.parse(data) }));
    socket.on('error', () => {});
    socket.on('close', () => {
      sockets.delete(port);
      setTimeout(connect, 200, port, fileName);
    });
  }

  vm.runInNewContext(readFileSync(path('plugin/code.js'), 'utf8'), { figma, __html__: '', setTimeout, Uint8Array });
}

before(async () => {
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path('server.js')] }));
  startFakeFigma();
});

after(async () => {
  stopped = true;
  sockets.forEach((socket) => socket.terminate());
  await client.close();
});

test('the port lists in the server, manifest and plugin window match', () => {
  for (const file of ['server.js', 'plugin/ui.html']) {
    assert.ok(readFileSync(path(file), 'utf8').includes(`[${PORTS.join(', ')}]`), file);
  }
});

test('lists the five tools', async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((tool) => tool.name).sort(), ['export_node_image', 'get_node', 'get_selection', 'join_channel', 'run_script']);
});

test('refuses commands before joining', async () => {
  const result = await call('get_selection');
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /join_channel/);
});

test('joins a channel', async () => {
  const joined = json(await call('join_channel', { channel: 'TESTCHAN' }));
  assert.equal(joined.file, 'Test file');
  assert.deepEqual(joined.contents, { pages: 1, layers: 1, variables: 1, textStyles: 1 });
  assert.equal(joined.note, undefined);
});

test('refuses connections from web pages', async () => {
  const [port] = sockets.keys();
  const socket = new WebSocket(`ws://127.0.0.1:${port}`, { origin: 'https://example.com' });
  const error = await new Promise((resolve) => socket.once('error', resolve));
  assert.match(error.message, /401/);
});

test('run_script returns its result and the changes', async () => {
  const output = json(await call('run_script', { code: 'figma.touch(); figma.addVariable(); return { mixed: figma.mixed, node: await figma.getNodeByIdAsync("1:2") }; // end' }));
  assert.deepEqual(output.result, { mixed: 'MIXED', node: { id: '1:2', name: 'Hero', type: 'FRAME' } });
  assert.equal(output.changes.total, 2);
  assert.deepEqual(output.changes.items[0], { id: '1:2', changes: ['fills'], name: 'Hero', kind: 'FRAME' });
  assert.deepEqual(output.changes.items[1].changes, ['CREATE']);
});

test('run_script reports errors and the changes made before them', async () => {
  const result = await call('run_script', { code: 'figma.touch(); throw new Error("boom");' });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /boom[\s\S]*Changes made before the error[\s\S]*fills/);
});

test('run_script reports syntax errors', async () => {
  const result = await call('run_script', { code: 'return (' });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /SyntaxError/);
});

test('run_script times out', async () => {
  const result = await call('run_script', { code: 'await new Promise(() => {});', timeout_seconds: 1 });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /No answer from Figma after 1s/);
});

test('reads the selection, a node and an image', async () => {
  assert.equal(json(await call('get_selection')).selection[0].id, '1:2');
  assert.deepEqual(json(await call('get_node', { node_id: '1:2', depth: 0 })).children, [{ id: '1:3', name: 'Title', type: 'TEXT' }]);
  assert.match((await call('get_node', { node_id: '9:9' })).content[0].text, /No layer/);
  const image = (await call('export_node_image', { node_id: '1:2' })).content[0];
  assert.deepEqual(image, { type: 'image', data: 'AQID', mimeType: 'image/png' });
});

test('run_script passes the helpers as `bridge`', async () => {
  const code = `
    const hero = bridge.find('Hero');
    await bridge.bind(hero, 'fill', 'surface/page');
    return {
      path: bridge.find('Page 1 > Hero > Title').id,
      byId: bridge.find('1:3').name,
      none: bridge.findAll('Nope').length,
      style: (await bridge.textStyle('Body/Small')).id,
      outline: await bridge.describe(hero, 1),
    };`;
  const { result } = json(await call('run_script', { code }));
  assert.deepEqual(result.path, '1:3');
  assert.equal(result.byId, 'Title');
  assert.equal(result.none, 0);
  assert.equal(result.style, 'S:1');
  assert.match(result.outline, /^Hero · FRAME · 1:2 · 100x50 · fill \{surface\/page\}\n  Title · TEXT · 1:3 · 80x20 · style Body\/Small · "Hello"$/);
  const missing = await call('run_script', { code: "bridge.find('Nope')" });
  assert.match(missing.content[0].text, /nothing matches "Nope"/);
});

test('ships the kickoff checklist as instructions and a prompt', async () => {
  assert.match(client.getInstructions(), /New file kickoff/);
  const { prompts } = await client.listPrompts();
  assert.deepEqual(prompts.map((prompt) => prompt.name), ['new_file_kickoff']);
  const prompt = await client.getPrompt({ name: 'new_file_kickoff' });
  assert.match(prompt.messages[0].content.text, /Get the user's approval/);
});

test('adds the optional working style and build defaults when they have content', () => {
  for (const [file, marker] of [['working-style.md', /working style below/], ['build-defaults.md', /build defaults below/]]) {
    const text = existsSync(path(file)) ? readFileSync(path(file), 'utf8').trim() : '';
    if (text) assert.ok(client.getInstructions().includes(text), file);
    else assert.doesNotMatch(client.getInstructions(), marker);
  }
});
