# Installing the Figma bridge on another computer

You need the Figma desktop app, Claude Code, and [Node.js](https://nodejs.org) 20 or newer.

## Mac

1. Clone the repository into your home folder:

   ```bash
   git clone https://github.com/wpblockstudio/figma-claude-bridge-plugin.git ~/figma-bridge
   ```

   Copying the folder works too. You can leave out `node_modules`, because the install step recreates it.
2. In Terminal, run:

   ```bash
   ~/figma-bridge/install.sh
   ```

   It checks Node, installs the dependencies and registers the bridge with Claude Code, using wherever the folder is. Run it again if you move the folder or change Node versions.
3. In Figma, open any design file, choose **Plugins > Development > Import plugin from manifest**, and pick `figma-bridge/plugin/manifest.json`.
4. Start a new Claude Code session. Run **Plugins > Development > Claude Bridge** in Figma and give Claude the channel id.

## What comes with it

`KICKOFF.md` is the checklist for starting a new design file. It ships in this folder, so Claude has it on any computer with the bridge: it's included in the bridge's instructions to Claude and is also available as the `new_file_kickoff` prompt. It only describes what to collect and in what order, with no design values.

`working-style.md` and `build-defaults.md` are how the bridge builds out of the box: its structure, naming and component conventions, and its starting values for new files. Both travel with the folder. Edit them to customize the bridge, or empty them to turn that part off (see the README).

## Windows

The script is for Mac only. In PowerShell, do the same steps by hand:

```powershell
cd $HOME\figma-bridge
npm install
claude mcp add --scope user figma-bridge -- "$((Get-Command node).Source)" "$HOME\figma-bridge\server.js"
```

Then import `plugin\manifest.json` in Figma, as in step 3 above.

## Removing it

```bash
claude mcp remove --scope user figma-bridge
```

In Figma, remove Claude Bridge under **Plugins > Development > Manage plugins in development**. Then delete the folder.
