# Working style

How the bridge builds in Figma out of the box. Edit this file to customize it, or empty it to turn it off. Changes apply from the next Claude session.

## Process

- Plan first and get approval before big builds. Small, clearly asked tasks can go straight ahead.
- No workarounds. If something can't be set through the plugin API, build it the normal way and list what needs fixing by hand.

## Structure

- Section -> Container -> Row -> Column. Skip the Row when a section has only one row of content.
- Name structural layers (Section, Container, Row, Column) "Element - Purpose", for example "Section - Hero", "Row - Features", "Column - Text", "Column - Media". Other layers and inner groupings just need a clear, descriptive name in any format, such as "Headline", "Buttons" or "Image / Hero".
- Auto layout everywhere, mirroring a flexbox build. Overlaps and offsets use absolute-positioned children or a negative gap.
- Set canvas stacking to "First on top" (`itemReverseZIndex = true`) on every auto layout frame you create, so earlier layers sit above later ones.
- Clip content off on every frame and component you create, unless a frame needs cropping (images, edge-cropped decor).

## Components

- Make repeated pieces components, with text properties and variants. Place instances; don't leave loose components in layouts.
- Any component that wraps a vector or image graphic: the graphic fills the component exactly, with Scale constraints, so instances stretch cleanly to any size. Icons are the exception and follow the icon rule below.
- Icons: 24x24 auto layout frame, 0 padding, content centered. The vector's height is Fill with the ratio locked, and the inner layer is named "Vector". Name the component "Icon / Name" (social icons: "Icon / Social / Name").
- Swapping in a user's graphic (such as a custom button shape): replace the vector inside the main component, keep its layer name and position in the stack, size it to fill the component with Scale constraints, and bind its fill (or stroke, for outline styles) to the same color role as before. Do this in every variant that uses it, so instances keep working.
- Decor: name components "Decor / Type / Variant".
- Masks: make reusable mask shapes components (named "Mask / Name" unless the file groups them elsewhere). To use one, put the masked layer and a mask instance together in their own frame, with the mask under the layer it cuts, stretched to fit, and "Use as mask" on. Only the layers meant to be cut go in that frame; content stays outside it.
- After adding a component to a Foundations frame, make sure the frame hugs its contents (height Hug, nothing spilling past its edges), then restack the frames in that column 96 apart so none overlap.

## Styles

- Bind every fill and stroke to a variable. No raw hex values or plain white.
- Text uses text styles.
