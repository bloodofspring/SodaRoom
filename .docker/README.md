# Docker

One container serves the static client, map chunks, and WebSocket `/ws`. SQLite lives on the `sodoroom-data` volume.

## Development

```bash
docker compose -f .docker/docker-compose.yml up app-dev
```

Vite: http://localhost:5173. Game server: http://localhost:3001.

## Production

```bash
DOCKERHUB_USERNAME=sodoroom docker compose -f .docker/docker-compose.yml up app-prod
```

The image listens on port 3000 inside the container and is published as `3001:3000`. Reverse proxy should terminate HTTPS and forward `/ws`.

## Build

```bash
docker build -t sodoroom/sodoroom:latest -f .docker/Dockerfile.production .
```
