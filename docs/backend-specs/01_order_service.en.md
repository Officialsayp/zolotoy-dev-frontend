# Order Service — Go Backend / Ozon Tech portfolio project

> [Русский оригинал](01_order_service.md) · English translation. This is a specification, not a claim that the service is already deployed.

> **Purpose of this file:** a standalone source of truth for a separate Order Service development conversation. A new conversation should treat this document as project requirements and should not extend the scope without an explicit reason.

## 1. Why this project exists

Order Service is the main portfolio project. It should demonstrate not the number of CRUD endpoints, but the ability to design and implement a business-critical backend: domain model, invariants, state machine, transactions, concurrent access, idempotency, PostgreSQL, events, tests, observability and operations.

The project should resemble a small but real e-commerce order service that the author can confidently defend in a technical interview.

### What the project must demonstrate to an interviewer

The candidate can:

- write a production-like Go service;
- separate domain/application/infrastructure layers without pointless abstraction;
- model aggregates and invariants using DDD;
- design REST APIs and version contracts;
- use PostgreSQL as more than a CRUD store;
- understand MVCC, locks, isolation levels, indexes and query plans;
- protect against duplicate requests and races;
- avoid holding a database transaction open during a network call;
- publish domain events through Transactional Outbox;
- write unit/integration/e2e tests;
- measure RPS, latency, error rate and DB/external-call latency;
- explain architectural trade-offs.

---

## 2. Project positioning

**Repository name:** `order-service`

**Canonical service name:** `order-service`

**Short GitHub description:**

> Production-oriented order management service written in Go: DDD aggregate, PostgreSQL, idempotent commands, payment state machine, transactional outbox, OpenAPI, observability and tests.

**Size:** one service, one primary PostgreSQL database. Kafka appears only as a domain-event transport at the interview-ready stage.

**Do not turn this project into a marketplace.** Catalog, inventory, full payment processing, logistics, promotional codes and recommendations are neighboring bounded contexts and should only be minimal stubs/adapters when required to demonstrate interactions.

---

## 3. Technology baseline

### Backend

- Go **1.27.x** or a newer stable version at development time.
- `net/http` + lightweight router (`chi`) **or** gRPC-first + grpc-gateway. For the first complete version, prefer `net/http`/`chi` so HTTP logic is not hidden behind code generation.
- PostgreSQL 17/18.
- `pgx/v5` for PostgreSQL.
- Migrations: `goose`.
- OpenAPI 3.x (`oapi-codegen` is acceptable, but the contract must remain human-readable).

> The supplied internal Ozon Go conventions mention the platform RPC framework `scratch`. Do not imitate it or build a custom equivalent for a public pet project: use standard/OSS tools and retain portable engineering ideas (contracts, gRPC/REST, context, observability, testability).
- Structured logging: `log/slog`.
- OpenTelemetry for traces/metrics integration.
- Prometheus + Grafana for local observability.
- Kafka only for outgoing domain events in the second stage.

### Frontend — not the main focus

A minimal web UI on Vue 3 + TypeScript + Vite/Nuxt:

- order list;
- order details;
- order creation;
- buttons for actions permitted by the current state;
- display of payment/order status and status history.

The frontend is a convenient API client and visual demonstration of scenarios, not a separate portfolio project.

### Infrastructure — not the main focus

Locally through Docker Compose:

- `order-service`;
- PostgreSQL;
- Kafka + UI after integrating the outbox publisher;
- Prometheus;
- Grafana;
- OTel Collector if necessary.

The repository should contain a `Dockerfile`, `compose.yaml`, healthchecks and an example `.env.example`. Kubernetes/Helm is a stretch goal.

---

## 4. Business context

The service manages the lifecycle of a buyer's order. An order contains products and their price at purchase time, payment method, delivery address, buyer comment and fulfillment state.

The key business characteristic is that two payment models are supported, but both are **online only**.

1. `prepaid` — the order is paid before further fulfillment.
2. `pay_on_receipt_online` — the order may be assembled and delivered unpaid, but can only be completed after successful online payment on receipt. There is no cash payment.

This deliberately makes the project more interesting than simple CRUD: order and payment states are related but must not be a single variable.

---

## 5. DDD model

### Bounded Context

Only **Order Management** is modeled. Catalog, user, payment provider and delivery are external contexts.

### Aggregate Root: `Order`

Order controls changes to its items and business states.

Example fields:

```text
Order
- ID
- BuyerID
- Status
- PaymentStatus
- PaymentMethod
- Items[]
- DeliveryAddress
- BuyerComment
- Total
- Version
- CreatedAt
- UpdatedAt
```

### Entity: `OrderItem`

```text
OrderItem
- ID
- ProductID
- ProductNameSnapshot
- Quantity
- UnitPrice
- TotalPrice
```

Importantly, `ProductNameSnapshot` and `UnitPrice` are stored in the order as snapshots. Later catalog changes must not modify an existing order.

### Value Objects

#### `Money`

- `Amount` is stored as an integer in minor currency units;
- `Currency` is explicit, even if the MVP supports only RUB;
- addition is permitted only for the same currency;
- no `float64` for money.

#### `DeliveryAddress`

A string or compact structure is acceptable initially. Do not design a separate Address Service.

#### `OrderStatus`

Recommended set:

```text
created
confirmed
processing
shipped
in_delivery
delivered
completed
cancellation_requested
cancelled
```

Not all statuses need to exist from the first commit. Explicit transitions are more important.

#### `PaymentStatus`

```text
awaiting
processing
paid
failed
refunded
```

Order status and Payment status exist independently.

---

## 6. Invariants

Invariants belong to the domain layer and must be checked on every operation, not only in the HTTP handler.

Minimum set:

1. An order cannot be created without `BuyerID`.
2. An order contains at least one item.
3. Quantity of each item > 0.
4. UnitPrice > 0.
5. The server computes Total rather than trusting the client.
6. Order items cannot change after confirmation.
7. `cancelled` and `completed` are terminal states.
8. No new payment can start while payment is already `processing` or `paid`.
9. A payment retry is allowed after `failed` if the order remains payable.
10. A cancelled order cannot be paid.
11. For `prepaid`, the order must not enter fulfillment before `paid`.
12. For `pay_on_receipt_online`, delivery before payment is allowed, but `delivered -> completed` requires `paid`.
13. Cancelling a paid order must initiate a refund rather than simply changing the payment status to `refunded` without a confirmed operation.
14. Every state change increments aggregate `Version`.

### The state machine must be explicit

Do not scatter checks such as `if status != ...` across the project. Prefer aggregate methods:

```go
func (o *Order) Confirm() error
func (o *Order) StartProcessing() error
func (o *Order) Ship() error
func (o *Order) StartDelivery() error
func (o *Order) MarkDelivered() error
func (o *Order) Complete() error
func (o *Order) RequestCancellation() error
func (o *Order) Cancel() error
func (o *Order) StartPayment() error
func (o *Order) PaymentSucceeded(...) error
func (o *Order) PaymentFailed(...) error
```

Each method either transitions the aggregate to a valid new state or returns a typed domain error.

---

## 7. Payment scenarios

### 7.1 `prepaid`

```text
Create Order
  -> payment=awaiting
Pay
  -> payment=processing
  -> payment provider
     -> success: payment=paid
     -> failure: payment=failed
Confirm / Processing / Delivery
  -> Complete
```

### 7.2 `pay_on_receipt_online`

```text
Create Order
  -> payment=awaiting
Confirm
  -> Processing
  -> Shipped
  -> InDelivery
  -> Delivered
Pay
  -> payment=processing
  -> success: paid
Complete
```

Calling `Pay` slightly before delivery is permissible if the business rule allows it. The key invariant is that `Complete()` is impossible without `paid`.

### Important architectural principle

An HTTP call to the payment provider must not occur inside an open PostgreSQL transaction.

A practical approach:

1. Short transaction: check order/payment state and set payment to `processing`.
2. Commit.
3. Call the payment gateway with its own idempotency key.
4. New short transaction: persist `paid` or `failed`.
5. Add a domain event to the outbox within the same transaction.

Consequently, be able to explain what happens if the process crashes between steps and how reconciliation/retry restores state.

---

## 8. API

All public methods start with `/api/v1`.

### Required endpoints

```text
POST   /api/v1/orders
GET    /api/v1/orders/{order_id}
GET    /api/v1/orders
POST   /api/v1/orders/{order_id}/pay
POST   /api/v1/orders/{order_id}/confirm
POST   /api/v1/orders/{order_id}/request-cancellation
POST   /api/v1/orders/{order_id}/cancel
POST   /api/v1/orders/{order_id}/complete
GET    /api/v1/orders/{order_id}/history
GET    /health/live
GET    /health/ready
GET    /metrics
GET    /swagger.json
```

`ship`, `in-delivery`, `delivered` can be separate command endpoints or a single internal endpoint for fulfillment status changes. Separate commands better demonstrate a state machine for this educational project.

### Create Order

Request:

```json
{
  "buyer_id": "...",
  "payment_method": "pay_on_receipt_online",
  "items": [
    {
      "product_id": "...",
      "name": "Keyboard",
      "quantity": 2,
      "unit_price": 499000,
      "currency": "RUB"
    }
  ],
  "delivery_address": "...",
  "buyer_comment": "..."
}
```

`total` is absent from the request.

### API errors

Uniform format:

```json
{
  "error": {
    "code": "ORDER_INVALID_STATE",
    "message": "order cannot be paid in current state",
    "details": {}
  }
}
```

Minimum mapping:

- `400` — validation/domain rule violation;
- `401` — unauthenticated;
- `403` — insufficient permissions;
- `404` — order not found;
- `409` may represent version/idempotency conflict in a more conventional public API; if the project deliberately follows the internal Ozon convention with a restricted code set, map conflicts to `400`. Document the decision;
- `429` — rate limit;
- `500` — internal error.

Do not return PostgreSQL error text to the client.

---

## 9. Idempotency

This is a mandatory part of the project.

At minimum, these must be idempotent:

- `POST /orders`;
- `POST /orders/{id}/pay`;
- `POST /orders/{id}/cancel`.

The client sends `Idempotency-Key`.

Database storage:

```text
idempotency_keys
- key
- operation
- request_hash
- status
- response_code
- response_body
- resource_id
- created_at
- expires_at
```

Rules:

1. Same key + same payload returns the previous result.
2. Same key + different payload returns a conflict/domain error.
3. Concurrent identical requests must not create two orders or payments.
4. A unique index is the final line of defense.

Be able to explain the difference between HTTP idempotency and business-operation idempotency.

---

## 10. Concurrent access

Typical case: `Pay` and `Cancel` arrive simultaneously, or two `Pay` commands arrive.

Recommended primary approach: **optimistic locking** using `version`:

```sql
UPDATE orders
SET status = $1,
    payment_status = $2,
    version = version + 1,
    updated_at = now()
WHERE id = $3
  AND version = $4;
```

`RowsAffected == 0` means concurrent modification; the application layer reloads the state and returns an understandable error or performs a bounded retry.

For selected critical operations, compare with `SELECT ... FOR UPDATE` and explain the trade-off.

### What to test

- Two concurrent `Pay` calls do not start two independent successful payments.
- `Cancel` and `Complete` cannot both win.
- The race detector finds no data races in in-memory code.

---

## 11. PostgreSQL schema

### `orders`

```text
id UUID PK
buyer_id UUID NOT NULL
status TEXT NOT NULL
payment_status TEXT NOT NULL
payment_method TEXT NOT NULL
delivery_address TEXT NOT NULL
buyer_comment TEXT
currency CHAR(3) NOT NULL
total_amount BIGINT NOT NULL
version BIGINT NOT NULL
created_at TIMESTAMPTZ NOT NULL
updated_at TIMESTAMPTZ NOT NULL
```

### `order_items`

```text
id UUID PK
order_id UUID NOT NULL
product_id UUID NOT NULL
product_name TEXT NOT NULL
quantity INT NOT NULL
unit_price BIGINT NOT NULL
currency CHAR(3) NOT NULL
```

### `payments`

```text
id UUID PK
order_id UUID NOT NULL
provider_payment_id TEXT
status TEXT NOT NULL
amount BIGINT NOT NULL
currency CHAR(3) NOT NULL
idempotency_key TEXT NOT NULL
created_at TIMESTAMPTZ NOT NULL
updated_at TIMESTAMPTZ NOT NULL
```

### `order_status_history`

```text
id BIGSERIAL PK
order_id UUID NOT NULL
old_status TEXT
new_status TEXT NOT NULL
reason TEXT
created_at TIMESTAMPTZ NOT NULL
```

### `outbox`

```text
id UUID PK
aggregate_id UUID NOT NULL
event_type TEXT NOT NULL
payload JSONB NOT NULL
created_at TIMESTAMPTZ NOT NULL
published_at TIMESTAMPTZ NULL
attempts INT NOT NULL DEFAULT 0
```

### Indexes

Minimum:

- PK on `orders.id`;
- `(buyer_id, created_at DESC, id DESC)` for the user's order list;
- `(status, created_at)` only if a corresponding query pattern actually exists;
- unique on `payments.idempotency_key` or `(order_id, idempotency_key)`;
- partial index on unpublished outbox, e.g. `WHERE published_at IS NULL`.

**Do not add indexes just in case.** Explain the query served by each index in README, including `EXPLAIN ANALYZE` before/after for at least 1–2 key queries.

### Foreign keys

To closely follow the supplied Ozon microservice conventions, deliberately omitting FK constraints and maintaining integrity in the service is an option. This is unusual for a typical pet project, so describe the trade-off in an ADR. Alternatively, use FK constraints locally and explicitly acknowledge the difference from the internal convention. The decision must be deliberate.

---

## 12. Pagination

Use cursor/keyset pagination for the order list rather than deep `OFFSET`.

Sort order:

```text
ORDER BY created_at DESC, id DESC
```

The cursor contains `(created_at, id)`.

Be able to explain:

- why `OFFSET 500000` is expensive;
- why deterministic `id` tie-breaking is needed;
- how keyset pagination behaves when new orders are inserted.

---

## 13. Domain events and Transactional Outbox

Events:

```text
order.created.v1
order.payment_started.v1
order.paid.v1
order.payment_failed.v1
order.cancellation_requested.v1
order.cancelled.v1
order.completed.v1
```

When the aggregate changes, writes to `orders/...` and insertion into `outbox` occur in **one PostgreSQL transaction**.

Separate publisher:

1. Takes a batch of `outbox` rows.
2. Publishes to Kafka.
3. Marks them as published.
4. Uses retry/backoff.
5. Allows duplicate publication; consumers must be idempotent.

For multiple publisher workers, `FOR UPDATE SKIP LOCKED` is useful.

Do not claim exactly-once end-to-end. Correct wording: durable local state + at-least-once publication + idempotent consumers.

---

## 14. Code architecture

Recommended structure:

```text
cmd/order-service/main.go
internal/
  domain/
    order/
      order.go
      item.go
      money.go
      status.go
      errors.go
      events.go
  application/
    commands/
    queries/
    ports/
  infrastructure/
    postgres/
    kafka/
    payment/
    observability/
  transport/
    http/
  config/
migrations/
api/openapi.yaml
deploy/
tests/
```

### Dependency rule

`domain` knows nothing about PostgreSQL, HTTP, Kafka or specific libraries.

`application` orchestrates use cases through interfaces/ports.

`infrastructure` implements ports.

`transport` maps HTTP request/response to application commands and back.

### Avoid overengineering

Do not create an interface for every struct. Use interfaces at real boundaries: repository, payment gateway, event publisher, clock/ID generator if testing requires them.

---

## 15. Errors in Go

Use sentinel/typed errors internally when an error is part of the business contract:

```text
ErrOrderNotFound
ErrInvalidOrderState
ErrPaymentAlreadyProcessing
ErrOrderAlreadyPaid
ErrVersionConflict
ErrIdempotencyConflict
```

Wrap infrastructure errors with context using `%w` and inspect them using `errors.Is/errors.As`.

Do not:

- compare `err.Error()`;
- lose the original error;
- return SQL/internal stack traces to users;
- log the same error at every layer.

---

## 16. Testing

### Domain unit tests — required

Table-driven tests for all state transitions.

Example `Complete()` matrix:

```text
delivered + paid -> completed
in_delivery + paid -> error
delivered + awaiting -> error
cancelled + paid -> error
completed + paid -> error
```

### Application unit tests

Mock/fake repositories and payment gateway:

- successful payment;
- provider timeout;
- retry after failed;
- version conflict;
- idempotent replay.

### Repository integration tests

With real PostgreSQL:

- migrations run from scratch;
- save/load aggregate;
- optimistic lock;
- outbox atomicity;
- keyset pagination;
- unique constraints/idempotency.

Isolate integration tests by build tag/env so ordinary `go test ./...` does not require running PostgreSQL.

### HTTP integration/e2e

At least one happy path and several business errors.

### Additional

- `go test -race ./...`;
- optional fuzz tests for parsing/validation;
- benchmark a hot domain/path only if useful.

---

## 17. Observability

### Structured logs

Required fields:

```text
service
request_id
trace_id
order_id (если есть)
buyer_id (если допустимо)
operation
duration_ms
error_code
```

Do not log sensitive payment data.

### Metrics

RED:

- request rate;
- error rate;
- request duration histogram.

Additional:

- DB query duration;
- DB pool acquired/idle/total;
- payment provider latency/error rate;
- optimistic lock conflicts;
- idempotency replays/conflicts;
- outbox pending count;
- outbox publish failures;
- Kafka publish latency.

For latency, use histograms/quantiles, not the mean as the primary estimate.

### Tracing

Span chain:

```text
HTTP request
  -> application command
  -> PostgreSQL
  -> payment provider / Kafka publisher
```

### SLO for an educational project

Do not imitate an enterprise SLA. It is sufficient to document, for example:

- availability for the demo deployment;
- p90/p95 latency for key read/write endpoints;
- error-rate target;
- outbox age/lag target.

The aim is to demonstrate SLI/SLO connected to specific measurable signals.

---

## 18. Security

Minimum:

- `Authorization` through Auth Service or local dev middleware;
- buyers can read only their own orders;
- internal transitions available to operator/admin roles;
- input limits for strings and number of items;
- rate limiting on write endpoints;
- request body size limit;
- HTTP server/client timeouts;
- secrets only through env/secret store, not Git.

Do not implement all Auth functionality inside Order Service.

---

## 19. Resilience

HTTP server:

- read header timeout;
- read/write/idle timeouts;
- graceful shutdown;
- context cancellation from request through repository/client.

Payment client:

- separate timeout;
- bounded retry only for retryable failures;
- exponential backoff + jitter;
- idempotency key;
- do not blindly retry `4xx`/business failures.

PostgreSQL:

- bounded pool;
- query context timeout;
- short transactions;
- no external network I/O inside a transaction.

---

## 20. CI/CD

GitHub Actions pipeline:

```text
1. gofmt/goimports check
2. go vet
3. golangci-lint
4. go test ./...
5. go test -race ./...
6. integration tests with PostgreSQL service container
7. build
8. docker build
9. vulnerability/dependency scan
```

Optional:

- OpenAPI lint;
- migration smoke test;
- k6 smoke performance test;
- image publish.

---

## 21. Repository documentation

README must contain:

1. problem statement;
2. architecture diagram;
3. domain/state diagram;
4. payment flows;
5. local launch;
6. API link;
7. DB schema;
8. consistency/idempotency decisions;
9. observability screenshot;
10. tests;
11. performance notes;
12. trade-offs / known limitations.

### ADR — at least 4

```text
ADR-001: DDD aggregate boundaries
ADR-002: optimistic locking vs SELECT FOR UPDATE
ADR-003: idempotency-key storage
ADR-004: transactional outbox
ADR-005: FK policy (опционально)
```

---

## 22. Development phases

### Phase 0 — Skeleton

- Go module;
- config;
- HTTP server;
- health endpoints;
- PostgreSQL connection;
- migrations;
- CI baseline.

### Phase 1 — Domain MVP

- Order/OrderItem/Money;
- state machine;
- create/get;
- domain unit tests.

After this phase, do not break the model without tests.

### Phase 2 — Order lifecycle

- list + keyset pagination;
- fulfillment transitions;
- cancellation;
- history;
- optimistic locking.

### Phase 3 — Payment

- both payment methods;
- fake payment provider;
- idempotency;
- retry/error model.

### Phase 4 — Production quality

- structured logs;
- metrics;
- traces;
- graceful shutdown/timeouts;
- integration tests;
- OpenAPI;
- frontend demo.

### Phase 5 — Events

- outbox;
- Kafka publisher;
- `order.*` events;
- lag/pending metrics.

At this stage the project is **interview-ready**.

### Phase 6 — Stretch

Only after interview-ready:

- Kubernetes/Helm;
- stress test + report;
- DB query tuning report;
- separate payment mock service over gRPC;
- reconciliation worker;
- saga discussion/PoC.

---

## 23. Definition of Done

The project is portfolio-ready when all of the following hold:

- service starts with one command/compose;
- migrations initialize a clean database;
- happy path works end to end;
- both payment methods enforce correct constraints;
- repeated commands do not produce duplicates;
- concurrency conflict is handled;
- unit + integration tests exist;
- `go test -race` passes;
- OpenAPI is available;
- health/readiness endpoints exist;
- Prometheus sees the service;
- Grafana displays at least rate/errors/latency;
- outbox survives temporary Kafka unavailability;
- README explains architecture and trade-offs;
- no secrets in code;
- reproducible demo scenario exists.

---

## 24. What deliberately NOT to do

Before the interview-ready version, do not add:

- 20 catalog entities;
- full inventory;
- real acquiring;
- complex promo engine;
- event sourcing;
- CQRS with separate read database;
- Kubernetes operator;
- service mesh;
- 10 brokers/data stores;
- universal generic repository;
- custom DI container.

All of these dilute the main signal of the project.

---

## 25. What to defend in an interview

After finishing, the author should explain without README:

1. Why is Order an aggregate root?
2. How does an entity differ from a value object?
3. Why is price stored as a snapshot?
4. Why is money an integer rather than a float?
5. Why must order status and payment status remain separate?
6. Which invariants does the aggregate guarantee?
7. What happens with two concurrent `Pay` calls?
8. Optimistic versus pessimistic locking.
9. What is MVCC?
10. What does `READ COMMITTED` provide, and when is another level needed?
11. What is a deadlock, and how could it occur here?
12. Why must the payment provider not be called inside a database transaction?
13. What happens if the provider successfully charges money but the service crashes before persisting `paid`?
14. Why use an idempotency key?
15. How does an idempotent API differ from deduplication?
16. Why use Transactional Outbox?
17. Why does outbox not magically provide exactly-once end-to-end?
18. At-most-once / at-least-once / exactly-once processing.
19. Why is cursor pagination better than a large OFFSET?
20. How to select an index for an order list?
21. What to examine in `EXPLAIN ANALYZE`?
22. Why is mean latency almost useless for an SLO?
23. Which service metrics are required?
24. How to diagnose a service becoming slow?
25. Where and why is `context.Context` used?
26. How does correct error wrapping with `%w` affect `errors.Is/As`?
27. How does the service shut down gracefully?
28. Where could data races occur inside Go code?
29. How does the design change at 100x load?
30. What becomes the first bottleneck, and how can measurements prove it?

---

## 26. Demo scenario

Prepare a reproducible demo for interviews/README:

1. Create a `pay_on_receipt_online` order.
2. Show that the order reaches `delivered` unpaid.
3. Attempt `complete` and receive a domain error.
4. Perform payment.
5. Repeat the same `Pay` with the same idempotency key — receive the same result without a second charge.
6. Successfully `complete`.
7. Open status history.
8. Show the outbox/Kafka record.
9. Open Grafana and a trace.

Separate demo: two concurrent `Pay` calls, where only one changes state.

---

## 27. Sources and engineering rationale

### Supplied Ozon materials

The design considers ideas from materials supplied by the user:

- `Конвенции _ Golang` — KISS/YAGNI, current Go versions, `go test`, linting, `t.Parallel`, capacity hints;
- `Конвенции _ микросервисы` — external REST, inter-service gRPC, UTC/RFC3339, documentation, Swagger, error model, prohibition of external service calls inside open DB transactions, required tests/observability;
- `Как мы работаем с базами данных` — MVCC, vacuum, planner/executor, EXPLAIN ANALYZE, developer responsibility for queries/schema;
- `Стабильность микросервисов` — Availability, Error Rate, Response Time quantiles, Kafka consumer lag, SLI/SLO;
- `GO_interviewer.md` — errors, concurrency, singleflight, production diagnostics, service metrics, deadlocks;
- `System_Design_interviewer.md` — DDD, caching, delivery guarantees, idempotency, Transactional Outbox, Saga, service communication;
- `databases_non_de_interviewer.md` — PostgreSQL indexes, query plans, vacuum, connections, isolation and performance diagnostics.

These materials are used as guidance for skills and engineering thinking, not as a claim that all internal requirements remain unchanged in 2026.

### Public sources

- Go release history: https://go.dev/doc/devel/release
- PostgreSQL documentation: https://www.postgresql.org/docs/current/
- OpenTelemetry Go: https://opentelemetry.io/docs/languages/go/
- Prometheus histograms: https://prometheus.io/docs/practices/histograms/
- Apache Kafka docs/design: https://kafka.apache.org/documentation/
- Ozon Tech public stack/profile: https://habr.com/ru/companies/ozontech/profile/

As of September 1, 2026, the source records Go 1.27.0 as the current stable Go release (August 19, 2026), so starting a new pet project with 1.27.x is reasonable.

---

## 28. Instructions for a new conversation

If this file is loaded into a new conversation, work iteratively:

1. First determine the current project phase.
2. Inspect existing code before proposing changes.
3. Explain the reason for every architectural check.
4. Do not rewrite the entire code if the user wants to understand it independently.
5. Check domain invariants and consistency of state transitions after each change.
6. Do not add technologies outside the current/next phase.
7. During review, separately assess correctness, concurrency, errors, database access, testability and compliance with this document.
8. When choosing among several solutions, explain trade-offs and recommend one.
