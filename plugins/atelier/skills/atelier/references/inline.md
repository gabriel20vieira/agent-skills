# Inline: small changes shown in the chat

A change too small for a mock page is shown in the chat instead: the alternatives side by side,
then one choice. No files under `docs/mocks/`, no server, no screenshots.

## When

Inline when **all** of these hold:

- one component, state or small area of one screen (a button, a badge, an empty state, a
  label, a column, a message, a spacing or colour tweak inside the theme, a small form field);
- 2 to 4 alternatives that differ in look, wording or placement, not in flow;
- no new screen, no navigation, no data or API change worth a blueprint.

A mock page instead when the change spans a screen or a flow, needs interaction to judge
(drag, a multi-step form, a live table), or the user asks for a page. Starting inline and moving
to a page later is fine; say so in one line.

## How

1. **Read what exists**: the component or screen in the code (or its mock, when there is one) and
   the project's theme tokens, so the alternatives use the real colours, fonts, corners and the
   project's components (`App*`, `references/components.md`).
2. **Draw the alternatives inline**, labelled A, B, C, when the session has a tool that draws in
   the chat (an SVG/diagram or HTML widget tool): one frame per alternative, same size and data,
   in the project's tokens, with the current version first when it helps ("Now"). Light only,
   unless dark mode is what is being decided.
3. **Under the drawing**, one line per alternative: what changes and its trade-off (space,
   clarity, i18n length, accessibility, effort). Mark the recommended one.
4. **Ask one question** with the alternatives as clickable choices (the question tool, the
   recommended first). Several independent small decisions: one question each, up to four.
5. **Say the choice back** in one line and build it (or record it in the brief when it belongs to
   a larger change). Nothing is written to `mocks.json`. Only a choice
   that binds later screens ("cancelled is always the outline badge") goes to the register
   (`atelier.mjs decide`).

Without a drawing tool: a short ASCII sketch or a Markdown table per alternative
(label, text, colour token, position), then the same question.

## Examples

- Badge for a cancelled sale: A red solid "Anulada", B outline with an icon, C strikethrough
  total with a grey "Anulada".
- Empty state of a list: A text only, B icon + text + button, C illustration + text.
- Confirm before deleting: A dialog, B inline "Undo" toast, C type the name to confirm.
