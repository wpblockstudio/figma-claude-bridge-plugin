/**
 * Runs inside Figma. ui.html holds the WebSockets and passes requests here as
 * { port, request: { id, command, params } }.
 *
 * Figma's sandbox can reject newer syntax, so this file sticks to ES2017.
 */
const SETTLE_MS = 400; // Figma reports changes slightly after they happen.
const DEFAULT_TIMEOUT_SECONDS = 60; // Same as server.js.
const MAX_LISTED_CHANGES = 100;

const brief = (node) => ({ id: node.id, name: node.name, type: node.type });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function findNode(id) {
  const node = await figma.getNodeByIdAsync(id);
  if (!node) throw new Error('No layer with id "' + id + '" in this file.');
  return node;
}

/** Turns any script result into something JSON can carry. */
function toPlain(value, ancestors) {
  if (value === undefined) return null;
  if (value === figma.mixed) return 'MIXED';
  if (typeof value === 'function') return '[function]';
  if (typeof value === 'symbol' || typeof value === 'bigint') return String(value);
  if (value === null || typeof value !== 'object') return value;
  if (value instanceof Uint8Array) return '[' + value.length + ' bytes]';
  if (value instanceof Error) return String(value);
  // Nodes, styles and variables: a full dump would be huge.
  if (typeof value.id === 'string' && typeof value.remove === 'function') return brief(value);
  if (ancestors.indexOf(value) !== -1) return '[circular]';

  const path = ancestors.concat([value]);
  if (value instanceof Map) return toPlain(Array.from(value.entries()), path);
  if (value instanceof Set) return toPlain(Array.from(value), path);
  if (Array.isArray(value)) return value.map((item) => toPlain(item, path));
  const plain = {};
  Object.keys(value).forEach((key) => {
    plain[key] = toPlain(value[key], path);
  });
  return plain;
}

/* ---------- Change summary ---------- */

let recordedChanges = null;

function recordChanges(event) {
  if (!recordedChanges) return;
  event.documentChanges.forEach((change) => {
    const target = change.node || change.style;
    const entry = recordedChanges.get(change.id) || { id: change.id, changes: [] };
    if (target && !target.removed) {
      entry.name = target.name;
      entry.kind = target.type;
    }
    const label =
      change.type === 'PROPERTY_CHANGE' || change.type === 'STYLE_PROPERTY_CHANGE'
        ? change.properties
        : [change.type];
    label.forEach((item) => {
      if (entry.changes.indexOf(item) === -1) entry.changes.push(item);
    });
    recordedChanges.set(change.id, entry);
  });
}

/** Figma has no change event for variables, so compare before and after. */
async function snapshotVariables() {
  const collections = await figma.variables.getLocalVariableCollectionsAsync();
  const variables = await figma.variables.getLocalVariablesAsync();
  const snapshot = new Map();
  collections.forEach((item) => {
    const state = JSON.stringify([item.name, item.modes]);
    snapshot.set(item.id, { name: item.name, kind: 'VARIABLE_COLLECTION', state: state });
  });
  variables.forEach((item) => {
    const state = JSON.stringify([item.name, item.valuesByMode, item.scopes, item.description]);
    snapshot.set(item.id, { name: item.name, kind: 'VARIABLE', state: state });
  });
  return snapshot;
}

function diffVariables(before, after) {
  const changes = [];
  const add = (id, item, change) => changes.push({ id: id, name: item.name, kind: item.kind, changes: [change] });
  after.forEach((item, id) => {
    if (!before.has(id)) add(id, item, 'CREATE');
    else if (before.get(id).state !== item.state) add(id, item, 'EDIT');
  });
  before.forEach((item, id) => {
    if (!after.has(id)) add(id, item, 'DELETE');
  });
  return changes;
}

/* ---------- Helpers for scripts (passed in as `bridge`) ---------- */

const PATH_SEPARATOR = ' > ';
const SIDES = ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'];
const CORNERS = ['topLeftRadius', 'topRightRadius', 'bottomRightRadius', 'bottomLeftRadius'];
const DIRECTIONS = { row: 'HORIZONTAL', column: 'VERTICAL', none: 'NONE' };

const hex = (color) =>
  '#' +
  [color.r, color.g, color.b]
    .map((part) => Math.round(part * 255).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();

/**
 * Finds layers by name. Steps are separated by " > " and each step can be
 * any depth below the previous one, like a CSS descendant selector. The
 * first step may be a page name; otherwise the whole file is searched. An
 * id such as "12:34" also works.
 */
function findAll(path, root) {
  if (/^I?[\d;:]+$/.test(path)) {
    const node = figma.root.findOne((item) => item.id === path);
    return node ? [node] : [];
  }
  const steps = path.split(PATH_SEPARATOR).map((step) => step.trim());
  let scopes = [root || figma.root];
  if (!root) {
    const page = figma.root.children.find((item) => item.name === steps[0]);
    if (page) {
      scopes = [page];
      steps.shift();
    }
  }
  steps.forEach((step) => {
    const matches = [];
    scopes.forEach((scope) => {
      if (scope.findAll) scope.findAll((node) => node.name === step).forEach((node) => matches.push(node));
    });
    scopes = matches;
  });
  return scopes;
}

function find(path, root) {
  const node = findAll(path, root)[0];
  if (!node) throw new Error('find: nothing matches "' + path + '".');
  return node;
}

async function variable(name, collectionName) {
  if (typeof name !== 'string') return name;
  const collections = await figma.variables.getLocalVariableCollectionsAsync();
  const matches = (await figma.variables.getLocalVariablesAsync()).filter((item) => {
    if (item.name !== name) return false;
    if (!collectionName) return true;
    const collection = collections.find((entry) => entry.id === item.variableCollectionId);
    return collection && collection.name === collectionName;
  });
  if (!matches.length) throw new Error('variable: no local variable "' + name + '".');
  if (matches.length > 1) {
    throw new Error('variable: "' + name + '" is in more than one collection; pass the collection name too.');
  }
  return matches[0];
}

async function textStyle(name) {
  const style = (await figma.getLocalTextStylesAsync()).find((item) => item.name === name);
  if (!style) throw new Error('textStyle: no local text style "' + name + '".');
  return style;
}

function bindPaint(node, key, target) {
  const paints = node[key] && node[key].length ? node[key].slice() : [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }];
  paints[0] = figma.variables.setBoundVariableForPaint(paints[0], 'color', target);
  node[key] = paints;
}

/**
 * Binds a variable (or a variable name) to a property. "fill" and "stroke"
 * bind the first paint, "padding" binds all four sides and "radius" all four
 * corners; anything else goes to node.setBoundVariable.
 */
async function bind(node, field, name) {
  const target = await variable(name);
  if (field === 'fill' || field === 'fills') bindPaint(node, 'fills', target);
  else if (field === 'stroke' || field === 'strokes') bindPaint(node, 'strokes', target);
  else if (field === 'padding') SIDES.forEach((side) => node.setBoundVariable(side, target));
  else if (field === 'radius') CORNERS.forEach((corner) => node.setBoundVariable(corner, target));
  else node.setBoundVariable(field, target);
  return node;
}

function sizing(value) {
  return typeof value === 'string' ? value.toUpperCase() : 'FIXED';
}

async function setSpacing(node, field, value) {
  if (typeof value === 'string') await bind(node, field, value);
  else node[field] = value;
}

/**
 * Sets up auto layout in one call. Numbers are set as they are; strings are
 * variable names to bind. width and height take "fill", "hug" or a number.
 * Fill needs the node to be inside an auto layout parent already.
 */
async function layout(node, options) {
  const settings = options || {};
  if (settings.dir) node.layoutMode = DIRECTIONS[settings.dir] || settings.dir;
  if (settings.gap !== undefined) await setSpacing(node, 'itemSpacing', settings.gap);
  if (settings.padding !== undefined) {
    const list = [].concat(settings.padding);
    const values =
      list.length === 1 ? [list[0], list[0], list[0], list[0]]
      : list.length === 2 ? [list[0], list[1], list[0], list[1]]
      : list;
    for (let index = 0; index < 4; index += 1) await setSpacing(node, SIDES[index], values[index]);
  }
  if (settings.align) node.primaryAxisAlignItems = settings.align.toUpperCase();
  if (settings.crossAlign) node.counterAxisAlignItems = settings.crossAlign.toUpperCase();
  if (settings.wrap !== undefined) node.layoutWrap = settings.wrap ? 'WRAP' : 'NO_WRAP';
  ['width', 'height'].forEach((axis) => {
    const value = settings[axis];
    if (value === undefined) return;
    const key = axis === 'width' ? 'layoutSizingHorizontal' : 'layoutSizingVertical';
    if (typeof value === 'number') {
      node[key] = 'FIXED';
      node.resize(axis === 'width' ? value : node.width, axis === 'height' ? value : node.height);
    } else node[key] = sizing(value);
  });
  return node;
}

/** A compact, readable outline of a layer and its children. */
async function describe(node, depth) {
  const names = new Map();
  (await figma.variables.getLocalVariablesAsync()).forEach((item) => names.set(item.id, item.name));
  const styles = new Map();
  (await figma.getLocalTextStylesAsync()).forEach((item) => styles.set(item.id, item.name));
  const alias = (value) => '{' + (names.get(value.id) || value.id) + '}';
  const paints = (list) =>
    list === figma.mixed ? 'mixed'
    : list.map((paint) => {
        const bound = paint.boundVariables && paint.boundVariables.color;
        const value = bound ? alias(bound) : paint.type === 'SOLID' ? hex(paint.color) : paint.type;
        return paint.visible === false ? value + ' (hidden)' : value;
      }).join(', ');

  const lines = [];
  const walk = (item, level) => {
    const parts = [item.name, item.type, item.id];
    if ('width' in item) parts.push(Math.round(item.width) + 'x' + Math.round(item.height));
    if (item.layoutMode && item.layoutMode !== 'NONE') {
      parts.push(item.layoutMode.toLowerCase() + ' gap ' + item.itemSpacing);
      parts.push('padding ' + SIDES.map((side) => item[side]).join('/'));
    }
    if (item.layoutSizingHorizontal) parts.push('size ' + item.layoutSizingHorizontal + '/' + item.layoutSizingVertical);
    if (item.layoutPositioning === 'ABSOLUTE') parts.push('absolute');
    if ('fills' in item && item.fills !== figma.mixed && item.fills.length) parts.push('fill ' + paints(item.fills));
    if ('strokes' in item && item.strokes.length) parts.push('stroke ' + paints(item.strokes));
    if (item.type === 'TEXT') {
      parts.push(item.textStyleId === figma.mixed ? 'style mixed' : 'style ' + (styles.get(item.textStyleId) || 'none'));
      parts.push(JSON.stringify(item.characters.length > 40 ? item.characters.slice(0, 40) + '…' : item.characters));
    }
    if ('clipsContent' in item && item.clipsContent) parts.push('clips');
    const bound = Object.keys(item.boundVariables || {}).filter((key) => key !== 'fills' && key !== 'strokes');
    if (bound.length) {
      parts.push('bound ' + bound.map((key) => {
        const value = item.boundVariables[key];
        return key + alias(Array.isArray(value) ? value[0] : value);
      }).join(' '));
    }
    lines.push('  '.repeat(level) + parts.join(' · '));
    if (item.children && level < depth) item.children.forEach((child) => walk(child, level + 1));
  };
  walk(node, 0);
  return lines.join('\n');
}

const bridge = { find, findAll, variable, textStyle, bind, layout, describe };

/* ---------- Commands ---------- */

async function runScript(params) {
  const before = await snapshotVariables();
  let result = null;
  let failure = null;

  figma.commitUndo(); // Keeps the script separate from the user's last edit.
  await wait(SETTLE_MS); // Lets changes the user just made report first.
  const recorded = new Map();
  recordedChanges = recorded;
  try {
    // Indirect eval: the script sees Figma's globals and `bridge`, not this file's variables.
    const script = (0, eval)('(async (bridge) => {\n' + params.code + '\n})');
    result = toPlain(await script(bridge), []);
  } catch (error) {
    failure = error;
  }
  await wait(SETTLE_MS);
  figma.commitUndo();

  const list = Array.from(recorded.values()).concat(diffVariables(before, await snapshotVariables()));
  if (recordedChanges === recorded) recordedChanges = null;
  const changes = { total: list.length, items: list.slice(0, MAX_LISTED_CHANGES) };

  if (failure) {
    const detail = failure && failure.message ? failure.name + ': ' + failure.message : String(failure);
    throw new Error(
      detail +
        (failure && failure.stack ? '\n' + failure.stack : '') +
        '\nChanges made before the error: ' +
        JSON.stringify(changes)
    );
  }
  return { result: result, changes: changes };
}

async function getSelection() {
  return {
    page: brief(figma.currentPage),
    selection: figma.currentPage.selection.map((node) =>
      Object.assign(brief(node), { x: node.x, y: node.y, width: node.width, height: node.height })
    ),
  };
}

function trimDepth(node, depth) {
  if (!node.children) return node;
  const children = node.children.map((child) => (depth > 0 ? trimDepth(child, depth - 1) : brief(child)));
  return Object.assign({}, node, { children: children });
}

async function getNode(params) {
  const node = await findNode(params.nodeId);
  if (typeof node.exportAsync !== 'function') throw new Error('A ' + node.type + ' cannot be read this way.');
  const data = await node.exportAsync({ format: 'JSON_REST_V1' });
  return trimDepth(data.document, params.depth);
}

async function exportNodeImage(params) {
  const node = await findNode(params.nodeId);
  if (typeof node.exportAsync !== 'function') throw new Error('A ' + node.type + ' cannot be exported.');
  const wide = !(node.height > node.width);
  const size = Math.min(params.maxSize, Math.ceil((wide ? node.width : node.height) || params.maxSize));
  const bytes = await node.exportAsync({
    format: 'PNG',
    constraint: { type: wide ? 'WIDTH' : 'HEIGHT', value: size },
  });
  return figma.base64Encode(bytes);
}

const commands = {
  run_script: runScript,
  get_selection: getSelection,
  get_node: getNode,
  export_node_image: exportNodeImage,
};

async function handle(message) {
  const request = message.request;
  const response = { id: request.id };
  try {
    if (!Object.prototype.hasOwnProperty.call(commands, request.command)) {
      throw new Error('Unknown command "' + request.command + '".');
    }
    response.result = await commands[request.command](request.params);
  } catch (error) {
    response.error = (error && error.message) || String(error);
  }
  figma.ui.postMessage({ type: 'response', port: message.port, response: response });
}

/* ---------- Start ---------- */

// One request at a time, so two Claude sessions cannot interleave edits.
let queue = Promise.resolve();

async function start() {
  figma.showUI(__html__, { width: 260, height: 150, themeColors: true });
  // Figma needs every page loaded before it reports document changes.
  await figma.loadAllPagesAsync();
  figma.on('documentchange', recordChanges);
  figma.ui.onmessage = (message) => {
    // A hung request must not block the next ones once Claude has given up on it.
    const seconds = message.request.timeoutSeconds || DEFAULT_TIMEOUT_SECONDS;
    queue = queue.then(() => Promise.race([handle(message), wait(seconds * 1000)]));
  };
  figma.ui.postMessage({ type: 'start', fileName: figma.root.name });
}

start().catch((error) => figma.closePlugin('Claude Bridge could not start: ' + error.message));
