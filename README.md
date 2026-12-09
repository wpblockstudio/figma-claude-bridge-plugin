# Figma bridge

Lets Claude Code on this Mac work in an open Figma file using the Figma plugin API.

```
Claude Code  <-- stdio (MCP) -->  server.js  <-- WebSocket, 127.0.0.1 only -->  Figma plugin
```

## Set up

Run `./install.sh`, then import `plugin/manifest.json` in Figma. [INSTALL.md](INSTALL.md) has the full steps, including Windows and moving it to another computer.

## Use

1. In Figma, run **Plugins > Development > Claude Bridge** and leave its window open.
2. Give Claude the channel id it shows. The id is new each time the plugin opens.

Keep Figma visible while connecting. macOS slows down hidden windows.

## New files

[KICKOFF.md](KICKOFF.md) is the checklist Claude follows when you start a new design file. Claude gets it with the bridge's instructions, and it's also available as the `new_file_kickoff` prompt.

## How it builds out of the box

The bridge ships with an opinionated way of working, kept in two files that Claude gets with the bridge's instructions:

- [working-style.md](working-style.md) is how it builds: Section > Container > Row > Column structure, "Element - Purpose" layer names, auto layout everywhere, components for repeated pieces, everything bound to variables, clip content off, "first on top" stacking, and icon and decor conventions.
- [build-defaults.md](build-defaults.md) is the starting setup for a new file: pages, layout sizes, variable collections, an 18px rem scale for spacing and radius, and a type scale. The kickoff uses these for anything you don't specify and marks them as defaults in the setup summary.

## Customizing

Edit either file to change how the bridge works; changes apply from the next Claude session. Empty or delete a file to turn that part off: without `working-style.md` Claude follows only your instructions, and without `build-defaults.md` the kickoff asks for every value.

## Tools

| Tool | What it does |
| --- | --- |
| `join_channel` | Connects to the file showing that channel id |
| `run_script` | Runs plugin API JavaScript; returns its result and a list of changes |
| `get_selection` | Lists the selected layers |
| `get_node` | Reads one layer |
| `export_node_image` | Exports a layer as PNG, for visual checks |

### Helpers in `run_script`

Scripts get a `bridge` object with a few general shortcuts. Plain plugin API code works without them.

| Helper | Example |
| --- | --- |
| `find(path)`, `findAll(path)` | `bridge.find('Card > Footer > Button')`. Steps are joined by ` > ` and can be any depth apart. Searches the whole file; the first step may be a page name to narrow it. An id like `'12:34'` also works. `find` throws if nothing matches. |
| `variable(name, collection?)` | `await bridge.variable('color/primary')` |
| `textStyle(name)` | `await bridge.textStyle('Heading/Large')` |
| `bind(node, field, variable)` | `await bridge.bind(node, 'fill', 'color/background')`. `fill` and `stroke` bind the first paint, `padding` all four sides, `radius` all four corners. Anything else goes to `setBoundVariable`. |
| `layout(node, options)` | `await bridge.layout(node, { dir: 'row', gap: 24, padding: [16, 32], crossAlign: 'center', width: 'fill' })`. Numbers are set as they are; strings are variable names to bind. `width` and `height` take `'fill'`, `'hug'` or a number. |
| `describe(node, depth)` | `await bridge.describe(node, 2)` returns a short text outline: size, layout, fills and bound variables. |

If a script fails part-way, its earlier changes stay in the file and are listed in the error.

Scripts run one at a time, in the order they arrive. Figma has no way to stop a running script from outside: if one passes its time limit, Claude gets an error and the next script can start, but the first keeps running until it finishes. Closing the plugin window stops it. Large jobs are best split into several smaller scripts.

## Safety

- **It can change or delete anything in the open file.** `run_script` runs plugin code written by Claude directly in your open Figma file, with the same access any plugin has. A wrong script could undo work or remove a page. Keep Figma's version history (**File > Show version history**) as your backstop.
- **It can't reach anything outside Figma.** The scripts run inside Figma's plugin sandbox, not on your computer. They can't open your other files or apps, and the plugin's network access is limited to the bridge's local ports.
- **Only your own computer can talk to it.** The server listens on 127.0.0.1 (localhost) only, turns away connections from web pages, and works only with the channel id shown in your plugin window.

## Good to know

- **Security:** the server listens on this Mac only and refuses web pages. It sends scripts only to the channel you gave it. Scripts can change anything in the open file.
- **Change list:** it also includes edits you make by hand while a script runs.
- **Sessions:** up to five Claude sessions can use Figma at once (ports 39410 to 39414).

## Test

`npm test` checks the server and plugin code together, without Figma.

## Plugin API notes

- Auto layout canvas stacking ("first on top" vs "last on top") is `frame.itemReverseZIndex`. `true` puts the first layer on top.
