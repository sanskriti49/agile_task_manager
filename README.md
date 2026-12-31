# Flux

An issue tracker for small software teams. Boards, sprints and reports, built so that filing and moving work takes seconds.

![CI](https://github.com/sanskriti49/agile_task_manager/actions/workflows/ci.yml/badge.svg)

![The board during a sprint](docs/images/board.png)

## What it does differently

**File an issue in one line.** `Checkout fails on Safari !urgent @aria #billing 3pt /bug` becomes an urgent bug, assigned, labelled and estimated.

**Standup writes itself.** One page shows what each person finished, what they are on, and who they are waiting for. Copy it into chat as text.

**It says early when a sprint won't fit.** The forecast compares the pace you have kept with the pace you need and shows the numbers. When the sprint ends, choose where unfinished work goes and it all moves.

**You rarely open an edit screen.** Change status, priority, assignee and estimate on the card. Select many issues and change them together. Everything common has a key; press `?` for the list.

**Nobody loses their writing.** If two people edit a description, the second sees both versions instead of silently overwriting the first.

**Commits update issues.** `fixes APP-43` in a commit message links the commit and closes the issue. GitHub and GitLab both work.

**Easy to move in, easy to leave.** Import the CSV that Jira exports. Export everything as CSV at any time. Run it on your own server with only PostgreSQL.

### Should you use this or Jira?

Flux suits a team of roughly 2 to 50 that works in sprints and wants little to configure. Choose Jira if you need custom workflows and fields, approval steps, single sign-on, detailed permissions, or its marketplace of add-ons. Flux has none of those.

| | |
| --- | --- |
| ![An issue open beside the board, in the dark theme](docs/images/issue-dark.png) | ![Reports](docs/images/reports.png) |

## Run it

**Everything in Docker**

```bash
cp .env.example .env   # then set JWT_SECRET
docker compose up --build
```

Open http://localhost:3000.

**For development** you need Node 22 and PostgreSQL 14 or newer.

```bash
cd server
npm install
cp .env.example .env   # then set DATABASE_URL and JWT_SECRET
npm run seed           # optional: example projects and people
npm run dev            # http://localhost:5000
```

```bash
cd client
npm install
npm run dev            # http://localhost:5173
```

The seed creates `sanskriti@flux.dev`, `aria@flux.dev`, `rohan@flux.dev` and `priya@flux.dev`, all with the password `password123`. It replaces existing data, so it refuses to run in production or on a database with other accounts.

## Settings

Only two are required. [`server/.env.example`](server/.env.example) describes them all.

| Variable | |
| --- | --- |
| `DATABASE_URL` | Required. PostgreSQL. |
| `JWT_SECRET` | Required. Signs sessions and file links. |
| `REDIS_URL` | Needed when you run more than one API instance. |
| `MONGO_URI` | Keeps activity history in MongoDB. Otherwise it stays in PostgreSQL. |
| `AWS_S3_BUCKET` and AWS keys | Keeps attachments in S3 or R2. Otherwise they are on the API's disk. |
| `GOOGLE_CLIENT_ID` | Turns on Google sign-in. Set `VITE_GOOGLE_CLIENT_ID` for the client too. |
| `CORS_ORIGIN` | Limits which sites may call the API. |
| `VITE_API_URL` | Client, at build time. Where the API is. |

## How it is built

React 19, TanStack Query, Tailwind and Socket.IO on the front. Node 22, Express 5 and PostgreSQL behind it, with optional Redis, MongoDB and S3.

[**docs/ARCHITECTURE.md**](docs/ARCHITECTURE.md) explains each decision: the transactional outbox, ordering under concurrent drags, conflict handling, what happens when each part fails, measured limits, and what is still weak.

## Tests

The server tests run against real databases rather than mocks. They write freely, so give them an empty one.

```bash
cd server
TEST_DATABASE_URL=postgresql://localhost/flux_test \
TEST_REDIS_URL=redis://localhost:6379 \
TEST_MONGO_URI=mongodb://localhost:27017/flux_test \
npm test
```

Without the Redis or MongoDB address, the tests that need them are skipped. For the client, run `npm test` and `npm run lint` in `client`.

## Upgrading from the first version

- Migrations run when the server starts. They repair duplicate issue keys and unknown statuses, so back up first.
- Git webhooks now have a separate address and secret for each project. Add them again from Settings.
- `AWS_S3_BUCKET` must be set to use S3. There is no default bucket name any more.
- There is no default database address any more, so `DATABASE_URL` must be set.
