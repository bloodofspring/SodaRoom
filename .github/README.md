# CI/CD Workflows

## Versions

- Node.js: `.nvmrc` (`26.3.1`, image `node:26-alpine`)
- Package manager: Yarn 1 at the repository root

## PR Checks (`pr-checks.yml`)

On pull requests to `master` and pushes to other branches:

1. `yarn install --frozen-lockfile`
2. `yarn lint`
3. `yarn test`
4. `yarn build`

## Release & Deploy (`deploy.yml`)

On push to `master`: Telegram notify, semantic-release, Docker image `$DOCKERHUB_USERNAME/sodoroom:latest`, VPS `docker compose up app-prod`. SQLite lives on the `sodoroom-data` volume.
