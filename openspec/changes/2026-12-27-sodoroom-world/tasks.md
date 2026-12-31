# Tasks: SodaRoom persistent 2D world

## 1. Spec and scaffold

- [x] 1.1 Keep this change spec as the L2 contract.
- [x] 1.2 Replace the Next.js archive with Yarn workspaces: `shared`, `server`, `client`, `tools/generate-map`.
- [x] 1.3 Serve a Vite client and a Node `/ws` echo/hello path.

## 2. Map

- [x] 2.1 Define map constants, chunk format, collision grid, room templates.
- [x] 2.2 Implement the seeded generator and write `data/map/`.
- [x] 2.3 Render streamed chunks in Phaser with placeholder tiles and a follow camera.

## 3. Movement and presence

- [x] 3.1 Name gate and `join` with `browserId`.
- [x] 3.2 Authoritative 4-direction move, click-to-move A*, wall collision, speed cap.
- [x] 3.3 Snapshots, remote avatars, interpolation.

## 4. Chat and arrows

- [x] 4.1 Enter chat, server validate/rate-limit, on-screen bubbles ~5s, no global log.
- [x] 4.2 Hold E: viewport arrows toward other players.

## 5. Shelves and books

- [x] 5.1 F/click shelf in range, list books.
- [x] 5.2 Read Markdown at the shelf only.
- [x] 5.3 Create/edit own book by `browserId`, sanitize HTML.

## 6. Ship

- [x] 6.1 Docker image, SQLite volume, rewrite CI and VPS deploy.
- [x] 6.2 Unit tests for generator, protocol, movement, book ownership.
