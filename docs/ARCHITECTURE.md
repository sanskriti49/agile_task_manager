# Architecture

How Flux is built, why, and where it stops working. Every claim here points at the code or a test that backs it.

- [The shape of it](#the-shape-of-it)
- [What happens when you drag a card](#what-happens-when-you-drag-a-card)
- [Decisions](#decisions)
- [What fails, and what happens then](#what-fails-and-what-happens-then)
- [Security](#security)
- [Measured performance and limits](#measured-performance-and-limits)
- [Known weaknesses](#known-weaknesses)
- [Questions worth being ready for](#questions-worth-being-ready-for)

## The shape of it

```mermaid
flowchart LR
    B[Browser<br/>React, TanStack Query] -- REST --> A1[API instance]
    B <-- WebSocket --> A1
    A1 --- A2[API instance n]
    A1 & A2 --> P[(PostgreSQL<br/>all state + outbox)]
    A1 & A2 <-. live updates .-> R[(Redis<br/>optional)]
    A1 & A2 -. history .-> M[(MongoDB<br/>optional)]
    B -- signed URL --> S[(S3 / R2, or<br/>the API's disk)]
    G[GitHub / GitLab] -- signed webhook --> A1
```

A modular monolith. One Node process serves REST and WebSockets, keeps no state of its own, and can run as several copies.

**PostgreSQL is the only thing Flux needs.** Redis, MongoDB and S3 each add something, and the app keeps working without them. That rule settles most of the questions below: if losing a component must not lose data, the data is in PostgreSQL first.

| Path | Holds |
| --- | --- |
| `server/routes` | URL, role required, input schema |
| `server/controllers` | One file per resource: transactions and queries |
| `server/services` | Rules shared between controllers: issues, outbox, realtime, storage |
| `server/migrations` | Numbered SQL, applied once and in order at startup |
| `client/src/lib` | Server cache, live updates, title and CSV parsers |
| `client/src/pages`, `board`, `issue`, `shell`, `ui` | Screens and the parts they share |

## What happens when you drag a card

1. The browser works out the new rank, moves the card at once, and marks the issue as *in flight* (`client/src/lib/queries.js`).
2. It sends `PATCH /tickets/:id/move` with the new status and the **neighbour** it was dropped after, not a position number. Its numbers may be out of date; "after FLUX-12" still means what the person saw.
3. The API looks up the issue's project from the issue itself and checks the person's role in it (`middleware/auth.js`).
4. In one transaction it locks the project row, computes a rank between the neighbours, updates the issue, and writes the history and notification events to the `outbox` table.
5. After the commit it broadcasts the updated issue. With Redis, that reaches people connected to other instances.
6. The outbox dispatcher delivers history and notifications.
7. Browsers apply the broadcast unless they have their own change to that issue in flight, or already show a newer version.

If step 4 fails, the card goes back and the reason is shown. If the process dies after step 4, the outbox still holds the events and any instance delivers them.

## Decisions

### Transactional outbox for side effects

**Problem.** Changing an issue also writes history and notifies people. Doing that after the commit loses it if the process dies in between. Doing it before the commit announces changes that may be rolled back. MongoDB cannot join a PostgreSQL transaction at all.

**Choice.** The event is a row in `outbox`, written in the same transaction as the change. Dispatchers claim rows with `FOR UPDATE SKIP LOCKED`, so instances share the work without coordinating (`services/outbox.js`).

- Notifications live in PostgreSQL and are inserted in the transaction that deletes the event: exactly once.
- MongoDB writes are at least once. The event id is the document's `_id`, so a repeat changes nothing.
- Failures retry after 2 s, 4 s, 8 s and so on, up to about an hour, 12 times. Then the row stays, with its error. `/api/health` reports the backlog.

**Cost.** One extra insert per change, and history appears milliseconds later rather than immediately.

**Rejected.** Kafka, RabbitMQ or a Redis queue. Each would be another system to run, and writing to PostgreSQL and a broker brings back the original problem unless there is an outbox in front of it anyway.

**Tests.** `outbox.test.js`: rollback leaves no event; a failure is retried without blocking others; five competing dispatchers deliver 200 events once each.

### A row lock per project, and fractional ranks

**Problem.** Card order has to survive two people dragging at the same time. Integer positions mean renumbering a column on every move.

**Choice.** `position` is a float and a move takes the midpoint between two neighbours: one row written. Moves lock the project row first, so two of them cannot choose the same gap. After roughly twenty moves into one gap there is no room left, so the project is re-spaced in one statement and open boards are told to refetch.

**Cost.** Writes within a project happen one at a time: about 230 moves a second here (see [measurements](#measured-performance-and-limits)). Different projects do not block each other. A team of fifty is nowhere near that.

**Rejected.** Optimistic retries, which do badly exactly when a board is busy. CRDTs, which solve offline editing that Flux does not offer. String ranks such as LexoRank avoid the float limit but still need re-spacing.

### Conflicts: last write wins, except for long text

For status, assignee or priority the latest choice is the right answer. A description is different: overwriting one destroys somebody's writing. The browser sends the text it started from as `base_description`. If that no longer matches, the API answers `409` and the person sees both versions (`client/src/issue/Description.jsx`).

**Rejected.** A version number on the whole issue. A teammate changing the priority would then block you from saving a description.

### Broadcast whole issues, and drop stale ones

Events carry the complete issue, so applying one twice does no harm and there is no patch to misapply. Two instances can deliver two updates in the wrong order, so browsers ignore an issue whose `updated_at` is older than what they show.

That only holds if timestamps follow commit order. `NOW()` is when a transaction *began*, which can be before it waited for the lock, so updates use `clock_timestamp()` after taking it. There is a test for that case, and it fails with `NOW()`.

Live events are not in the outbox. A missed one costs a stale card, and the browser refetches whenever it reconnects.

### Redis for fan-out only

Sockets live in one process's memory, so with two instances half the team would miss updates. The Socket.IO Redis adapter forwards broadcasts between instances. Presence is computed by asking connected sockets rather than kept as a list, so a crashed instance leaves no ghosts. Redis stores nothing. If it goes down, updates stay within each instance.

`cluster.test.js` starts two real API processes and checks that an issue created on one reaches a browser on the other.

### MongoDB for history, with PostgreSQL behind it

History is append-only, never joined, and its shape varies by event, which suits a document store and keeps the fastest-growing data out of the main database.

This is the least essential part of the design. A PostgreSQL table does the job until history is very large, which is why MongoDB is optional: without it history goes to `activity_log`, and reads merge both stores. Starting again, I would begin with PostgreSQL alone and partition that table by month.

### Files skip the API

The browser asks for a signed URL and uploads directly to S3, so a 25 MB file never occupies the API. Without S3 the API issues signed links of the same shape to its own disk, and the browser runs the same code either way. Only images and PDFs open in the browser; an uploaded HTML or SVG file always downloads, because it could contain script.

### The browser picks the issue's id

`POST /tickets` accepts a UUID. A repeated create with the same id returns the first issue instead of making another, so a double click or a retry on a bad connection is safe.

### Server state in a cache, interface state in the URL

TanStack Query owns everything that came from the API. Filters, grouping and the open issue are in the URL, so a view can be bookmarked, shared, and closed with Back. The only global stores left are the session, the theme and which dialog is open.

### Reports use recorded data only

An earlier version filled gaps with made-up values such as a 3.2-day cycle time. Now cycle time counts only issues with both a start and an end, and says how many that was. The sprint forecast compares two numbers, the pace so far and the pace needed, and says nothing before the first full day (`controllers/analyticsController.js`). It is arithmetic, not machine learning, and people can check it.

## What fails, and what happens then

| Failure | Effect |
| --- | --- |
| An API instance crashes | Its open requests fail. Browsers reconnect to another instance and refetch. Its undelivered events are picked up by the others. |
| Redis is down | Live updates reach only people on the same instance. Nothing is lost. |
| MongoDB goes down | History is written to PostgreSQL. Entries only in MongoDB are hidden until it returns. |
| MongoDB is down at startup | History uses PostgreSQL until the API restarts. |
| S3 is down | Uploads and downloads fail with a message. Everything else works. |
| PostgreSQL is down | Flux is down. `/api/health` answers 503 and `/api/live` still answers 200, so an orchestrator does not restart healthy processes in a loop. |
| A slow query | Cancelled after 15 seconds, so it cannot use up the connection pool. |
| A deploy | On `SIGTERM` the process stops accepting work, finishes open requests and the current outbox batch, then exits. |
| Two instances start together | An advisory lock lets one apply migrations while the other waits. A failed migration stops startup. |
| A webhook is delivered twice | A unique index on issue and commit makes the second one do nothing. |

## Security

- **Access** is checked on every request against the current membership, so removing someone takes effect at once, including on their open socket. The project is always derived from the issue. It used to be read from the request body, which let a member of any project edit issues in all of them.
- **Roles.** Viewers read. Members edit issues. Admins manage people. Only owners appoint admins or delete the project.
- **Webhooks** carry an HMAC signature over the raw body, with a separate secret per project, compared in constant time.
- **Input** is validated with zod before it reaches a controller, and every query is parameterised.
- **Passwords** are hashed with bcrypt. Sign-in is limited to 30 attempts per address every 15 minutes (`routes/authRoutes.js`).
- **CSV export** neutralises cells that a spreadsheet would run as formulas.

## Measured performance and limits

One API process and PostgreSQL 16 on the same 4-core machine, with one project of 5,000 issues. The load generator shared those cores, so read these as rough, and as a floor.

| Request | Clients | p50 | p95 | Throughput |
| --- | --- | --- | --- | --- |
| Open one issue | 20 | 33 ms | 45 ms | 586/s |
| Change status, one project | 20 | 79 ms | 95 ms | 248/s |
| Change status, 20 projects | 20 | 42 ms | 74 ms | 445/s |
| Drag, one project | 20 | 88 ms | 101 ms | 227/s |
| Search | 10 | 71 ms | 106 ms | 136/s |
| Reports | 4 | 44 ms | 91 ms | 82/s |
| Load all 5,000 issues | 2 | 161 ms | 220 ms | 12/s |

The last row is what breaks first. The board loads every issue in the project, which makes filtering and dragging instant, but at 5,000 issues that is 4.3 MB of JSON before compression. In the order I would do them:

1. **Past about 5,000 issues in a project:** leave descriptions out of the list and load finished issues on demand.
2. **More traffic:** add API instances. Watch connections, since each instance holds up to 10 (`DATABASE_POOL_SIZE`), and put PgBouncer in front.
3. **Heavy reporting:** move reports to a read replica.
4. **Very large history:** partition it by month.
5. **One PostgreSQL is no longer enough:** shard by project. No transaction spans two projects, so the boundary is already there.

## Known weaknesses

- Sessions are JWTs that last 7 days, kept in `localStorage`. They cannot be revoked one by one, and a script injected into the page could read them. Short-lived tokens with a refresh token in an `HttpOnly` cookie would fix both.
- There is no password reset or email verification, because Flux does not send email.
- Rate limits are counted per instance, so three instances allow three times as much. A Redis store for the limiter would fix that.
- If a MongoDB write succeeds but its reply is lost, and MongoDB is unreachable on the retry, that history line is recorded in both stores.
- Outbox events can be delivered out of order after a retry. History sorts by the time of the change, so it still reads correctly.
- Every project shares one database. Separation between them depends on the access check, not on row-level security.

## Questions worth being ready for

**Why not microservices?** One team, one database, and changes that must commit together. Splitting would replace a transaction with a distributed one and gain nothing at this size. The outbox is the seam: a notification service could consume it without the issue code changing.

**Why PostgreSQL and MongoDB?** PostgreSQL because issues, sprints and members are relational and need transactions. MongoDB for history, and it is honestly optional; see [above](#mongodb-for-history-with-postgresql-behind-it).

**Is anything delivered exactly once?** Notifications are, because their effect shares a transaction with removing the event. Across two systems exactly-once delivery is not possible, so MongoDB gets at-least-once delivery and an idempotent write.

**Two people drag the same card at the same moment. What happens?** Both requests queue on the project's row lock. The second is applied to the result of the first, everyone receives both, and all boards end on the second.

**Why is `SKIP LOCKED` needed?** Without it, a second dispatcher would wait for rows the first is already handling, then find them gone. With it, the second takes the next rows.

**How do you stop circular blockers?** A recursive query follows everything the blocked issue already blocks. If it reaches the blocker, the link is refused. It runs under the project lock, so two halves of a loop cannot be added at once.

**Why poll the outbox when you could use `LISTEN/NOTIFY`?** The dispatcher runs right after each commit, so normal delivery is immediate. The 5-second poll only covers retries and events left by a dead instance. `NOTIFY` would need its own connection and would still need the poll.

**What would you change first?** Session handling, then the size of the issue list.
