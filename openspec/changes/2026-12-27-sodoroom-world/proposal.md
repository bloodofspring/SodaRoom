# Proposal: SodaRoom persistent 2D world

## Why

The repository currently hosts a Next.js archive UI. The product is now SodaRoom: a low-concurrency browser world on one static generated map. The old archive stack, API client, and page tree do not serve that product and will be removed.

## What

Replace the Next.js archive with a Yarn workspace:

- Offline map generator writes a committed static world.
- Phaser client renders a 2D pixel top-down map with chunk streaming.
- Node.js WebSocket server owns movement, chat, and shelf books.
- SQLite stores Markdown books bound to shelves.
- Docker image on a VPS serves the client, map files, and `/ws`.

Players enter a display name, walk with keyboard or click, chat in on-screen bubbles, hold E for arrows to other players, and read or write books only at a shelf.

## Scope

In scope for v1: name gate, `browserId` in `localStorage`, authoritative movement, proximity chat bubbles, hold-E arrows, shelf books with author edit, placeholder art, unit tests for generator/protocol/books/movement, VPS Docker deploy.

Out of scope: accounts, unique names, global chat, voice/video, mobile layout, in-browser map editing, runtime regeneration, NPCs, combat, inventory, minimap, moderation dashboard, Colyseus, analytics.

## Impact

- Deletes `app/` Next.js archive and related CI/Docker assumptions.
- Adds `client/`, `server/`, `shared/`, `tools/generate-map/`, `data/map/`.
- Rewrites GitHub PR checks and VPS deploy for the new image.
- SQLite file lives on a Docker volume and is not committed.

## Compliance

No accounts and no third-party analytics. Display names and Markdown books are user-generated content stored on the operator VPS. `browserId` is a random UUID, not a fingerprint. Chat is ephemeral and not persisted.
