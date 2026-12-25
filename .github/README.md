# CI/CD Workflows

Проект использует GitHub Actions для CI, релизов и деплоя.

## Версии и политика обновлений

- **Node.js**: версия задаётся в `app/.nvmrc` (сейчас `26.3.1`, соответствует `node:26-alpine`). CI читает её через `actions/setup-node` (`node-version-file`); Docker-образы — `node:26-alpine`.
- **GitHub Actions**: официальные actions — по major-тегу (`@v6`, `@v4`, `@v7`). Сторонние (`appleboy/*`) — **только по полному commit SHA** с комментарием версии в workflow.
- **Dependabot**: `.github/dependabot.yml` — еженедельные PR на обновление `github-actions`.

## Workflows

### PR Checks (`pr-checks.yml`)

Запускается при:

- pull request в `master`;
- push в любую ветку, кроме `master`.

Шаги (рабочая директория `app/`):

1. `yarn install --frozen-lockfile`
2. `yarn lint` (ESLint, Stylelint, `tsc --noEmit`)
3. `yarn test` (Jest)
4. `yarn build` (Next.js production build; `NEXT_PUBLIC_API_BASE_URL=http://localhost:8200`)

## Публичная конфигурация фронтенда

- `NEXT_PUBLIC_API_BASE_URL` — публичный URL API, вшивается в клиентский бандл **на этапе сборки**. Значение для деплоя задаётся repository variable `NEXT_PUBLIC_API_BASE_URL`; `deploy.yml` передаёт его как `build-args` в `.docker/Dockerfile.production`.
- Смена URL требует **новой сборки образа**: runtime `environment` для `NEXT_PUBLIC_*` в `docker-compose.yml` не действует (`app-prod` использует готовый образ из CI).
- CORS на бэкенде: `CORS_ALLOWED_ORIGINS` должен содержать точный origin сайта (`http://localhost:3000` в dev, `https://<domain>` в prod). Сайт и API — на одном registrable domain; cookie `bs_session` — host-only `SameSite=Lax`, в production `Secure` (нужен HTTPS на обоих хостах).
- Секреты (bootstrap-пароль, значения cookie, токены) в `NEXT_PUBLIC_*` не попадают.


### Release & Deploy (`deploy.yml`)

Запускается при push в `master`. Jobs:

1. **notify-deploy-start** — уведомление в Telegram о старте деплоя.
2. **release** — `semantic-release` (версия, changelog, GitHub Release). Нужен полный git history (`fetch-depth: 0`).
3. **deploy** — сборка и push Docker-образа (`.docker/Dockerfile.production`), port knocking, деплой на VPS по SSH (`docker compose`).
4. **notify-deploy-result** — Telegram при успехе или ошибке деплоя.

`concurrency` отменяет параллельные деплои одной ветки.

**Секреты для release:**

- `GITHUB_TOKEN` — выдаётся Actions автоматически.

**Секреты для deploy:**

- `DOCKERHUB_USERNAME`, `DOCKERHUB_PASSWORD`
- `VPS_HOST`, `VPS_USERNAME`, `VPS_SSH_KEY`, `VPS_PROJECT_PATH`, `VPS_PORT_KNOCK`
- `TELEGRAM_TO`, `TELEGRAM_TOKEN`

## Локальная проверка

- Node: `nvm use` / `fnm use` в каталоге `app/` (файл `.nvmrc`).
- Workflows локально: [act](https://github.com/nektos/act) (секреты и Telegram/SSH нужно подставить вручную).
