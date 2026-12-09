# New file kickoff

Bring this up yourself at the start of a new project: when the user mentions a new design, template or project, or when `join_channel` reports the file looks new (no layers and no variables). It only covers collecting what's needed and the order of work. The values themselves always come from the user.

1. **Take any input.** A typed list, a pasted email or brief, a screenshot, or a design image all work. Read colors, fonts and sections from whatever is given. Sample colors from images rather than guessing.
2. **Fill in a setup summary** and show it to the user:
   - File name
   - Colors: brand, accent and neutrals, each with a full 50–900 ramp generated around the given value
   - Color roles: which ramp step each role (surfaces, text, borders, accents) uses
   - Fonts and type scale: style names, sizes, line heights and weights
   - Spacing scale and radius scale
   - Layout: frame width, content width and side padding
   - Pages and sections to set up
   - Buttons: corner style (square, rounded with a radius step, or pill), sizes, styles (such as Primary, Secondary, Accent), text case, icon option, and custom shape yes or no (placeholder SVGs per size that the user can swap for their own). Read these from the design if one is given and mark them as guesses; otherwise ask.
   
   Ask about anything missing, or offer a sensible default. Mark every value you guessed.
3. **Get the user's approval** of the summary, and apply any changes they ask for.
4. **The user creates the empty file**, opens the Claude Bridge plugin in it and sends the channel id.
5. **Build the foundations in one pass:**
   - Pages
   - Variables: primitives with the ramps, then roles that point at ramp steps, plus spacing, radius and layout values
   - Text styles
   - A Foundations page showing swatches, a type specimen, spacing and radius
   - If a custom button shape was chosen: the Button set with a Standard / Custom Shape property and generated placeholder shapes for each size. Tell the user these are placeholders and that they can send their own SVGs to swap in.
   - An empty page skeleton with the listed sections
   
   Check the result in the same script, then report back.
6. **Take tasks from there.** The user brings in graphics and asks for sections, components and fixes. Plan anything large and get approval before building it.
