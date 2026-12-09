# Build defaults

The bridge's starting values for a new file. During the kickoff, use these for anything the user doesn't specify, and list them in the setup summary as defaults so the user can change them. Edit this file to customize the defaults, or empty it and the kickoff asks for everything. Changes apply from the next Claude session.

## File

- File name: "Brand - Industry Template".
- Pages: "Foundations & Components" (laid out as in "Foundations page" below) and "Homepage - Desktop".
- File thumbnail: the Desktop frame on "Homepage - Desktop" (`figma.setFileThumbnailNodeAsync`), set when that frame is created.

## Layout

- Desktop frame: 1440 wide, vertical auto layout, height Hug, fill bound to surface/page.
- Container: width Fill, max width 1308, centered.
- Section side padding: 24.
- Reference grid (visual guide only): 12 columns, 24 gutter.

## Variables

One mode per collection.

- Primitives: a full 50–900 ramp for each color, with the base color at 500.
- Color roles follow the design's theme. For a dark design, surface/page is dark and text/primary and text/muted are light; for a light design it's the reverse. Set them from the design during the kickoff.
- Color roles: brand/primary, accent, dark; surface/page, surface/card, surface/section, surface/highlight; text/primary, text/muted, text/inverse, text/brand-dark; border.
- Spacing (rem steps, 18 root): 4, 9, 18, 27, 36, 54, 72, 96, 108, 144. section-y: 96.
- Radius (rem steps, 18 root): xs 4, sm 9, md 18, lg 27, xl 36, 2xl 54, pill.
- Layout: frame width, container max, gutter, and similar layout values.

## Type

Open-license fonts only.

- Display (hero-size type, above the headings): Display/Heading 68/64 in the heading font; Display/Body 26/32 Bold in the body font.
- Headings: H1 56/64, H2 44/52, H3 34/42, H4 26/34.
- Body: 4XL 72/80, 3XL 32/44, 2XL 28/38, XL 24/34, Large 22/32, Regular 18/28, Small 16/24, XS 14/22.
- Eyebrows: line height equals size, at 16, 18 and 22.
- Buttons: one text style per button size, for example Small 16/24, Default 18/28, Large 20/30, Bold.

## Components

- Button: one component set. Its corner style, sizes, styles, text case and custom shape option come from the kickoff, never from a default. Structure: Style and Size variant properties, a Label text property, and an optional icon (any icon, left or right). Padding scales with size on the spacing scale (for example Small 9/27, Default 18/36, Large 27/54). Corners are bound to the radius variable for the chosen corner style.
- Custom button shape (optional, chosen in the kickoff): adds a Shape property, Standard or Custom. Custom variants replace the frame's fill and corners with a background shape per size, drawn at that size's typical width (about 150x42, 210x64 and 260x82) so stretching stays invisible. Generated shapes have an organic, hand-drawn edge (not regular zigzags) and are placeholders for the user's own SVGs. The shape is a vector named "Shape", absolutely positioned behind the label, filling the button with Scale constraints and bound to the button's color role. Secondary uses it as an outline.
- Heading Lockup: one component set for every section heading, with Size and Align variant properties. Every variant fills the width of its parent (horizontal sizing Fill), and placed instances are set to Fill too, so a lockup always spans its container. Size has four options, each pairing a heading style with a body style and a body max width that keeps lines readable: Hero (Display/Heading over Body/XL, max 720), Large (H1 over Body/XL, max 720), Normal (H2 over Body/Large, max 640) and Small (H3 over Body/Regular, max 560). Align is Left or Center, and Center also centers the text. Each variant is a vertical auto layout with a gap of 4 (bound to the 4 spacing variable): an Eyebrow in Label/Eyebrow (accent color), the Heading (text/brand-dark), and the Body (text/primary, Fill width up to its max width, height Hug). Properties: Eyebrow and Body booleans, both on by default, and Eyebrow Text, Heading and Body Text text properties. Template decor that belongs to the heading, such as a highlight swatch behind it or a burst beside it, is added as more booleans, off by default, and placed absolutely or beside the heading so turning it on never moves anything.

## Foundations page

Top-level frames on "Foundations & Components", all 1440 wide (width bound to the frame variable), vertical auto layout, height Hug, padding 54, gap 36, no corner radius. The fill is bound to the template's own surface/page color role (never a fixed color), so each Foundations page matches its template's design. Three columns 96 apart (x = 0, 1536, 3072), frames in a column stacked 96 apart:

- Column 1: Swatches.
- Column 2: Type Specimen.
- Column 3, top to bottom: Spacing, Radius, Icons, Credits & Licenses, Buttons, Decor, Headings.

Documentation text uses its own "Doc" styles in Inter, so it stays separate from the template's type: Doc/Title (Bold 34/42) for frame titles, Doc/Heading (Semi Bold 26/34) for group titles, Doc/Body (Regular 18/28), Doc/Label (Regular 16/24) and Doc/Caption (Regular 14/22) for labels. Only live samples, buttons and components use the template's styles. All Foundations text, strokes and fills are bound to color roles, never fixed colors: titles and names use text/primary, captions use text/muted, swatch outlines use border/default, and specimen bars and tiles use brand/primary. A dark or light theme then carries through automatically.

- **Swatches:** one group per primitive ramp (group title, then a row of the 50–900 chips, gap 18). Each chip is a 112-wide tile: a 112x72 swatch (radius xs, border/default stroke, fill bound to the variable) with its variable name below in Doc/Caption, text/muted. After the ramps, a "Color roles" group with rows for brand and accent, surface, and text and border, using the same tiles.
- **Type Specimen:** one row per text style, Display first, then headings, body, labels and buttons. Each row is a Doc/Caption line ("Style · Font Weight, case, size/line height") above a "Lorem ipsum dolor sit amet" sample in that style, gap 4.
- **Spacing:** one row per spacing variable: a 24-tall bar (fill brand/primary, width bound to the variable) and its value in Doc/Label, gap 18. Rows 18 apart, with section-y last.
- **Radius:** a row of 144x96 tiles (fill brand/primary, all corners bound to the radius variable), each labeled "name · value" in Doc/Label, tiles 36 apart, pill last.
- **Icons:** the icon components in a row, 18 apart.
- **Credits & Licenses:** one entry per font: the font name in Doc/Heading and its use and license in Doc/Body, text/muted.
- **Buttons:** the Button component set on a surface/brand panel (padding 36, gap 18), then a Nav Link component on a surface/section panel.
- **Decor:** one row per decor type, 54 apart.
- **Headings:** the Heading Lockup component set stacked vertically, 54 apart.

On a new build, Icons, Buttons, Decor and Headings start empty, holding only their title until those components exist.
