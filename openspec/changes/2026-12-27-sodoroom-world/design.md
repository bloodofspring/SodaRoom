# Design: SodaRoom persistent 2D world

## Architecture

```
Browser (Phaser + DOM overlays)
  HTTP  -> static client, /map/* chunks
  WS    -> /ws JSON protocol
Node process
  simulation 15 Hz, snapshots 15 Hz
  SQLite books
  collision + shelves loaded at boot
Offline generator -> data/map/
```

The server is authoritative. The client sends intent. Chunk streaming applies to the map, not to players: every snapshot includes all connected players.

## Packages

| Path | Role |
|---|---|
| `shared/` | Protocol types, map constants, collision, pathfinding, validation |
| `tools/generate-map/` | Seeded chaotic room stamp + corridor connectivity |
| `data/map/` | `manifest.json`, chunk JSON, `shelves.json`, `collision.json` |
| `client/` | Vite, Phaser, DOM UI |
| `server/` | HTTP static, WebSocket, SQLite, tick loop |

Yarn 1 workspaces. Node from `.nvmrc` (26.x). SQLite via Node `node:sqlite` (`DatabaseSync`) so Alpine images need no native addon compile.

## Map

- Tile 16×16 px, world 256×256 tiles, chunk 32×32.
- Room templates 16–32 tiles with `floor` / `wall` / `shelfSlot`.
- Generator: fill walls, stamp random rooms (later stamp wins), drunk-walk corridors, flood-fill until one walkable component, emit shelves with stable `shelfId`.
- Runtime: map never mutates. Regenerating the map is an offline commit. Books key off `shelfId`.
- Client loads a 5×5 chunk window around the camera.

## Movement

- 4-direction keyboard. Click sends `moveTo { tx, ty }`; server A* and steps the path.
- Speed cap and wall collision on the server.
- Positions in world pixels. Camera follows the local avatar.

## Protocol

JSON over WebSocket. Unknown messages ignored. Gameplay messages require a completed `join`.

Client: `join`, `move`, `moveTo`, `chat`, `shelfOpen`, `bookGet`, `bookSave`.

Server: `welcome`, `snapshot`, `playerJoin`, `playerLeave`, `chat`, `shelf`, `book`, `error`.

Limits: name 24 chars, chat 200 chars, title 80, markdown 20_000. Chat ~1 / 700 ms. Book save ~1 / 2 s. WS payload cap 32 KiB.

## Identity and books

`browserId` = `crypto.randomUUID()` in `localStorage` key `sodoroom.browserId`. Names need not be unique. Clearing storage loses edit rights.

Table `books (id, shelf_id, author_browser_id, author_name, title, markdown, created_at, updated_at)`.

Create / list / read require Chebyshev-or-Euclidean proximity of 1.5 tiles to the shelf tile. Edit requires matching `author_browser_id`. Markdown rendered with a sanitizer. Chat bubbles are plain text.

Reconnect with the same `browserId` is a new `playerId` and a fresh spawn. Position is not restored in v1.

## Client UI

- Phaser: tiles, avatars, nameplates, chat bubbles, hold-E arrows.
- DOM: name gate, chat bar, shelf modal, Markdown textarea + preview, toasts.
- Keys: WASD/arrows move, Enter chat, hold E arrows, F or click shelf, Esc closes UI.
- Integer zoom, pixelated scaling. Desktop first. Player-facing copy: Russian. Product name: SodaRoom.

## Server process

Single Node process: static files, `/ws`, in-memory players, collision at boot, SQLite on disk. No Redis. Reverse proxy terminates TLS.

On boot: migrate schema, load map, listen. On shutdown: close sockets and database.

## Security

Server collision and speed, shelf distance checks, length caps, Markdown/chat sanitization, WS size cap, SQLite not served over HTTP, no secrets in the client bundle.

## Testing

Unit tests cover flood-fill connectivity, chunk indexing, protocol guards, book ownership, distance checks, wall rejection, and a fixed-seed generator snapshot of manifest fields plus shelf count.

## Defaults

4-direction movement, F/click shelves, hold E arrows, 256×256 / 32 / 16, Russian UI, placeholder colored tiles and a simple avatar.
