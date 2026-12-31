# Goal — mobile-shelf-actions

Derived from `prompt.md` (language: ru).

## Goal
When a player is near a shelf on a touch device without a physical keyboard (phone/tablet), show on-screen buttons for creating a book and viewing the shelf books (the existing N and F keyboard actions, same behavior). The buttons appear to the right of the shelf info plate (book count). Style them in the site's pixel-art palette. Scale the shelf info plate and its text with the viewport and make it generally smaller.

## User value
Touch-device players can open a shelf and create a book without a keyboard; the shelf prompt no longer dominates small screens.

## Success criteria
- While near a shelf and no panel is open, touch/keyboard-less devices see two buttons: view shelf books (F) and create a book (N).
- Each button triggers the same logic as the corresponding keyboard key (F: open shelf books; N: open new-book editor) through the existing callbacks/queue paths.
- Buttons are displayed to the right of the shelf info plate, in the site's visual style (borders, palette, pixelated rendering, Press Start 2P).
- The shelf info plate and its text size scale with viewport (clamp/vw-based) and are smaller than the current fixed 16px / padding size.
- Keyboard devices keep existing keyboard behavior and hint; layout does not overlap/overflow on narrow viewports.
- `yarn lint` (eslint + type-check) and `yarn test` pass.

## Non-goals
- Redesigning movement/touch controls beyond shelf actions.
- Changing the server protocol or book/shelf logic.
- Adding new dependencies.
- Changing desktop-only UI panels or editor flow.
