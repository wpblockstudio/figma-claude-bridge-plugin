# Build defaults

The bridge's starting values for a new file. During the kickoff, use these for anything the user doesn't specify, and list them in the setup summary as defaults so the user can change them. Edit this file to customize the defaults, or empty it and the kickoff asks for everything. Changes apply from the next Claude session.

## File

- File name: "Brand - Industry Template".
- Pages: "Foundations & Components" and "Homepage - Desktop".
- File thumbnail: the Desktop frame on "Homepage - Desktop" (`figma.setFileThumbnailNodeAsync`), set when that frame is created.
- Foundations frames: Swatches (one row per ramp), Type specimen, Spacing specimen, Icons, Decor, Buttons, Credits & Licenses.

## Layout

- Desktop frame: 1440 wide, vertical auto layout, height Hug, fill bound to surface/page.
- Container: width Fill, max width 1308, centered.
- Section side padding: 24.
- Reference grid (visual guide only): 12 columns, 24 gutter.

## Variables

One mode per collection.

- Primitives: a full 50–900 ramp for each color, with the base color at 500.
- Color roles: brand/primary, accent, dark; surface/page, surface/card, surface/section, surface/highlight; text/primary, text/inverse, text/brand-dark; border.
- Spacing (rem steps, 18 root): 4, 9, 18, 27, 36, 54, 72, 96, 108, 144. section-y: 96.
- Radius (rem steps, 18 root): xs 4, sm 9, md 18, lg 27, xl 36, 2xl 54, pill.
- Layout: frame width, container max, gutter, and similar layout values.

## Type

Open-license fonts only.

- Display (hero-size type, above the headings): Display/Heading 68/64 in the heading font; Display/Body 26/32 Bold in the body font.
- Headings: H1 56/64, H2 44/52, H3 34/42, H4 26/34.
- Body: 4XL 72/80, 3XL 32/44, 2XL 28/38, XL 24/34, Large 22/32, Regular 18/28, Small 16/24, XS 14/22.
- Eyebrows: line height equals size, at 16, 18 and 22.
- Buttons: Default 18/28 Bold, Large 22/32 Bold.
