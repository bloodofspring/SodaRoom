# SodaRoom

Браузерный 2D-мир: одна статичная карта, аватар после ввода имени, чат над головой, стрелки к другим игрокам и книги на полках.

## Requirements

- Node.js from `.nvmrc`
- Yarn 1.22

## Setup

```bash
yarn install
yarn generate-map
yarn test
```

Development (two processes):

```bash
yarn workspace @sodoroom/server dev
yarn workspace @sodoroom/client dev
```

Open http://localhost:5173

Production:

```bash
yarn build
PORT=3000 yarn start
```

Карта генерируется один раз и лежит в `data/map/`. Книги пишутся в `data/sodoroom.sqlite`.
