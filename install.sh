#!/usr/bin/env bash
# Sets up the Figma bridge on this Mac: installs dependencies and registers
# the MCP server with Claude Code. Safe to run again, for example after
# moving the folder or changing Node versions.
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NAME="figma-bridge"

fail() { echo "Error: $*" >&2; exit 1; }

# 1. Node.js 20 or newer
command -v node >/dev/null 2>&1 || fail "Node.js is not installed. Get it from https://nodejs.org, then run this again."
NODE="$(command -v node)"
MAJOR="$("$NODE" -p 'process.versions.node.split(".")[0]')"
[ "$MAJOR" -ge 20 ] || fail "Node.js 20 or newer is needed (found $("$NODE" -v))."
echo "Node.js $("$NODE" -v) at $NODE"

# 2. Dependencies
(cd "$DIR" && npm install --no-fund --no-audit)

# 3. Claude Code: the CLI on PATH, or the one inside the Claude desktop app
CLAUDE="$(command -v claude || true)"
if [ -z "$CLAUDE" ]; then
  CLAUDE="$(ls -t "$HOME/Library/Application Support/Claude/claude-code"/*/*/claude.app/Contents/MacOS/claude 2>/dev/null | head -1 || true)"
fi
if [ -z "$CLAUDE" ]; then
  echo
  echo "Claude Code was not found. Install it, then register the bridge with:"
  echo "  claude mcp add --scope user $NAME -- \"$NODE\" \"$DIR/server.js\""
  exit 1
fi

# Re-register so the paths always point at this folder and this Node.
(cd "$HOME" && "$CLAUDE" mcp remove --scope user "$NAME" >/dev/null 2>&1 || true)
(cd "$HOME" && "$CLAUDE" mcp add --scope user "$NAME" -- "$NODE" "$DIR/server.js")

echo
echo "Done. Next, in the Figma desktop app: Plugins > Development > Import plugin from manifest,"
echo "and pick $DIR/plugin/manifest.json. New Claude Code sessions will have the bridge."
