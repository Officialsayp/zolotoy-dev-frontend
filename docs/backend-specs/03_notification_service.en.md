# Notification Service — Go Backend / Ozon Tech portfolio project

> [Русский оригинал](03_notification_service.md) · English translation. This is a specification, not a claim that the service is already deployed.

> **Purpose of this file:** a standalone source of truth for a separate Notification Service conversation. The project must demonstrate asynchronous processing, Kafka, delivery guarantees, idempotent consumers, retries, DLQ, worker concurrency and operational visibility.

## 1. Why this project exists

Notification Service is a project about an **event-driven backend**. It should answer questions that ordinary HTTP CRUD does not address:

- how a consumer processes messages at least once;
- what happens on a duplicate event;
- when committing a Kafka offset is safe;
- how to separate event ingestion from sending to an external provider;
- how to implement retry/backoff;
- how to avoid blocking a partition on slow email delivery;
- how to survive provider failure;
- where a DLQ appears;
- what exactly once means in practice;
- how to scale workers;
- which metrics matter for queues and background tasks.

Keep the project compact: do not build a marketing delivery platform. It receives business events and reliably sends several kinds of notifications.

---

## 2. Positioning

**Repository:** `notification-service`

**Canonical service name:** `notification-service`

**GitHub description:**

> Event-driven notification service in Go using Kafka and PostgreSQL: idempotent consumption, durable delivery jobs, retry/backoff, DLQ, concurrent workers, provider adapters, metrics and tracing.

### Main technical theme

**At-least-once delivery + idempotent processing**, not simply sending email.

---

## 3. Stack

### Backend

- Go 1.27.x+;
- Kafka;
- PostgreSQL;
- `pgx/v5`;
- Kafka client: a current supported library such as `franz-go`;
- `net/http` + `chi` for admin/read API;
- `log/slog`;
- OpenTelemetry;
- Prometheus/Grafana;
- Mailpit for local email demonstration;

> Do not copy internal Ozon platform libraries from supplied conventions. The project must be entirely reproducible with public OSS components while retaining portable principles: correct contracts, context/timeouts, observability, tests and short transactions.
- Telegram adapter optional with mock/fake transport.

### Frontend — minimal

Vue 3 + TypeScript admin UI:

- notification jobs list;
- status/channel/event type filter;
- attempts details;
- retry button for dead-letter/failed job;
- simple delivery success/failure statistics.

### Infrastructure

Docker Compose:

- notification-service;
- PostgreSQL;
- Kafka;
- Kafka UI;
- Mailpit;
- Prometheus;
- Grafana.

This is the most infrastructure-intensive of the four projects, because infrastructure is directly connected to the subject of study.

---

## 4. Business scenario

The service subscribes to Order Service events:

```text
order.created.v1
order.paid.v1
order.cancelled.v1
order.completed.v1
```

Notification examples (original localized messages retained):

```text
order.created -> email: "Заказ создан"
order.paid -> email + telegram: "Оплата получена"
order.cancelled -> email: "Заказ отменен"
order.completed -> email: "Заказ завершен"
```

Notification Service does not own order state. It trusts the event as an input fact and stores only data needed for notification.

---

## 5. Event contract

Minimum envelope:

```json
{
  "event_id": "uuid",
  "event_type": "order.paid.v1",
  "occurred_at": "2026-09-01T16:00:00Z",
  "producer": "order-service",
  "aggregate_id": "order-uuid",
  "correlation_id": "uuid",
  "payload": {
    "buyer_id": "uuid",
    "email": "user@example.com",
    "order_id": "uuid",
    "total_amount": 998000,
    "currency": "RUB"
  }
}
```

### Requirements

- `event_id` is globally unique;
- `event_type` includes major version;
- time uses UTC/RFC3339;
- payload contains a snapshot of data needed by the consumer;
- consumer should not synchronously call back into Order Service just to finish rendering an email when avoidable;
- schema evolution must be backward compatible within a version.

### Why a snapshot

The `order.paid` event should be as self-contained as reasonably possible. Otherwise notification processing depends on source availability and current state.

---

## 6. Kafka topology

Minimum:

```text
orders.events.v1
notifications.dlq.v1
```

Consumer group:

```text
notification-service-v1
```

### Partition key

Use `order_id` or `buyer_id` depending on required ordering.

For the project choose `order_id`: events for one order retain order within one partition.

Be able to explain that Kafka guarantees ordering only **within a partition**, not across the whole topic.

### Number of partitions

Three are sufficient for the local project. Explain in README that partitions determine the upper bound of useful consumer-group parallelism for one topic.

---

## 7. Delivery guarantees

### Producer -> Kafka

Order Service is treated as an at-least-once publisher through Transactional Outbox.

Therefore Notification Service must regard duplicates as normal.

### Kafka -> Notification Service

Main guarantee — **at least once processing**.

Do not claim exactly once notifications in README. External email/Telegram providers almost always invalidate that simple guarantee.

Correct wording:

> Kafka events are processed at least once. Local notification job creation is idempotent by event identity. Actual delivery to an external provider aims for effectively-once when a provider idempotency key is supported; otherwise rare duplicates can occur during the crash window after a successful side effect.

This is a central interview talking point.

---

## 8. Consumer pipeline

Recommended architecture: Kafka consumer does not send email directly.

```text
Kafka
  -> Consumer
      -> short PostgreSQL transaction
          1. deduplicate event
          2. create notification jobs
      -> commit transaction
      -> commit Kafka offset

PostgreSQL jobs
  -> Worker pool
      -> provider
      -> mark sent/retry/dead
```

Benefits:

- consumer releases the Kafka partition quickly;
- provider outage does not block ingestion;
- retry state is durable;
- jobs can be observed and replayed;
- backpressure becomes manageable.

---

## 9. Idempotent consumer / Inbox

Table:

```text
consumed_events
- event_id UUID PK
- event_type TEXT NOT NULL
- received_at TIMESTAMPTZ NOT NULL
- payload_hash BYTEA
```

In one transaction:

```text
BEGIN
  INSERT consumed_events ... ON CONFLICT DO NOTHING
  if inserted:
      INSERT notification_jobs ...
COMMIT
```

If the event was already processed:

- do not create a second job;
- consider the message successfully processed;
- offset can be committed.

### Why retaining recent event IDs in memory is insufficient

Deduplication disappears after restart. Horizontally scaled instances do not share memory. Durable shared state is needed.

---

## 10. Notification jobs

### `notification_jobs`

```text
id UUID PK
event_id UUID NOT NULL
recipient_id UUID NULL
channel TEXT NOT NULL
recipient TEXT NOT NULL
template_key TEXT NOT NULL
payload JSONB NOT NULL
status TEXT NOT NULL
attempt_count INT NOT NULL
next_attempt_at TIMESTAMPTZ NOT NULL
provider_message_id TEXT NULL
last_error_code TEXT NULL
created_at TIMESTAMPTZ NOT NULL
updated_at TIMESTAMPTZ NOT NULL
sent_at TIMESTAMPTZ NULL
```

Status:

```text
pending
processing
retry_wait
sent
dead
cancelled
```

Unique constraint:

```text
(event_id, channel, recipient, template_key)
```

This provides additional protection against duplicates.

### `delivery_attempts`

```text
id BIGSERIAL PK
job_id UUID NOT NULL
attempt_no INT NOT NULL
started_at TIMESTAMPTZ NOT NULL
finished_at TIMESTAMPTZ
result TEXT
provider_status TEXT
error_code TEXT
latency_ms INT
```

Do not store provider secrets/raw sensitive payload.

---

## 11. PostgreSQL worker queue

Workers obtain jobs with a query like:

```sql
SELECT id
FROM notification_jobs
WHERE status IN ('pending', 'retry_wait')
  AND next_attempt_at <= now()
ORDER BY next_attempt_at, created_at
FOR UPDATE SKIP LOCKED
LIMIT $1;
```

After claiming, set job to `processing` in a short transaction.

### Why `SKIP LOCKED`

Several worker goroutines/processes can take different jobs without waiting for each other's locks. PostgreSQL explicitly identifies queue-like tables as an appropriate use of `SKIP LOCKED`.

### Important constraint

Do not hold a row lock open during a network call to the provider.

Claim:

```text
BEGIN -> lock/mark processing -> COMMIT
```

Then network I/O.

After the response, record success/failure in a separate transaction.

---

## 12. Crash windows and effectively-once

Critical scenario:

```text
worker -> provider SEND success
process crashes
before UPDATE job SET status='sent'
```

After timeout the job will be sent again.

### Options

1. **Provider idempotency key** — best option. Send `job_id` as provider idempotency key.
2. Provider API allows querying status by external request ID.
3. Without provider support, accept an at-least-once side effect and document rare duplicates.

Do not build a false exactly-once model through the local database: a local transaction cannot atomically commit together with an external email provider.

---

## 13. Retry policy

Retry only retryable errors:

- timeout;
- connection reset;
- provider 429;
- provider 5xx.

Do not retry automatically:

- invalid recipient;
- malformed template data;
- permanent provider 4xx;
- revoked destination.

### Backoff

Example:

```text
attempt 1: immediately
attempt 2: +5s
attempt 3: +30s
attempt 4: +2m
attempt 5: +10m
attempt 6: +30m
```

Add jitter so many jobs do not wake simultaneously.

After `max_attempts` -> `dead`.

### Retry-After

If provider returns `Retry-After`, take it into account when the value is reasonable.

---

## 14. DLQ

Two different concepts must not be conflated.

### Kafka DLQ

`notifications.dlq.v1` — an event cannot be correctly parsed/validated/processed because it is a poison message.

DLQ message contains:

```text
original event metadata
safe error code
failed_at
consumer version
```

### Delivery dead jobs

`notification_jobs.status=dead` — incoming event was valid but a particular notification could not be delivered within the retry budget.

Admin API can perform manual retry.

---

## 15. Templates

Do not build a CMS.

In MVP templates live in code or embedded files:

```text
order_created_email_v1
order_paid_email_v1
order_cancelled_email_v1
```

Template renderer:

- strictly typed/validated input;
- HTML escaping;
- subject/body;
- optional locale.

### Template versioning

Job stores `template_key`/version so a retry a day later does not suddenly render a completely different, incompatible template.

Rendered content snapshots may be stored for fully deterministic retries. This is a good option for MVP.

---

## 16. Provider adapters

Interface:

```go
type Sender interface {
    Send(ctx context.Context, msg Message) (ProviderResult, error)
}
```

Implementations:

- `EmailSender` -> SMTP/Mailpit;
- `TelegramSender` -> HTTP API/fake;
- `FakeSender` -> deterministic tests.

### Timeouts

Each provider client has its own timeout.

### Concurrency limits

Email and Telegram can have different limits.

Worker pool should support per-provider semaphore/rate limit rather than launching unlimited goroutines.

---

## 17. Go concurrency

This project must use goroutines meaningfully.

### Worker pool

```text
scheduler/claimer
 -> jobs channel (bounded)
 -> N workers
 -> provider-specific semaphore
```

### Requirements

- bounded queue;
- context cancellation;
- no goroutine leaks;
- graceful shutdown;
- `WaitGroup`/`errgroup`;
- no concurrent `append/map write` without synchronization;
- `go test -race`.

### Backpressure

When the worker pool is full:

- do not create unlimited goroutines;
- stop taking new jobs faster than the system can process them;
- Kafka ingestion may continue creating durable jobs up to a reasonable DB/storage threshold.

Be able to explain the difference between buffering and backpressure.

---

## 18. Ordering

Kafka preserves ordering within a partition, but after events become parallel jobs, actual sending order may change.

For most notification use cases this is acceptable.

If strict per-order ordering is required:

- partition key `order_id`;
- sequencing/version in event;
- worker serialization per aggregate;
- or predecessor state check.

**Do not implement strict ordering without a business requirement.** Document the trade-off.

---

## 19. Preferences — limited scope

A simple preference layer may be added:

```text
notification_preferences
- user_id
- event_type
- email_enabled
- telegram_enabled
```

Do not turn recipient data into a User Service.

In MVP the event can contain an email/Telegram recipient snapshot.

Preferences are a stretch/interview-ready add-on if core reliability is already complete.

---

## 20. Admin/read API

```text
GET  /api/v1/notifications
GET  /api/v1/notifications/{id}
POST /api/v1/notifications/{id}/retry
GET  /api/v1/events/{event_id}
GET  /health/live
GET  /health/ready
GET  /metrics
GET  /swagger.json
```

Pagination — keyset on `(created_at, id)`.

Admin endpoints are protected by role middleware through Auth Service/dev auth.

---

## 21. Error classification

Classify infrastructure errors into application concepts:

```text
RetryableProviderError
PermanentProviderError
RateLimitedProviderError
InvalidTemplateError
InvalidEventError
StorageError
```

Do not retry on `err != nil` without classification.

Preserve `errors.Is/As` through `%w`.

---

## 22. Observability

### Kafka metrics

- consumer lag records;
- records consumed/sec;
- event processing latency;
- deserialization/validation errors;
- duplicate events count;
- rebalance count/duration if provided by library.

### Jobs

- pending jobs;
- oldest pending job age;
- retry_wait count;
- processing count;
- sent rate;
- dead count;
- attempts distribution.

### Provider

- request count by provider/result;
- latency histogram;
- 429 rate;
- timeout rate;
- success rate.

### HTTP/admin

- RPS;
- error rate;
- latency.

### DB

- query duration;
- pool usage;
- lock/contention symptoms.

### Traces

Connect `event_id`, `correlation_id`, `job_id`.

Trace:

```text
Kafka consume
  -> inbox transaction
  -> job create

worker claim
  -> provider send
  -> status update
```

Do not attempt one infinitely long trace over hours of retry; links/correlation IDs are better.

---

## 23. SLI/SLO

Useful for the project:

- consumer lag below chosen threshold;
- age of oldest pending notification below threshold;
- provider-independent job creation success rate;
- p95 event->job latency;
- p95 job->sent latency by channel;
- dead-job ratio.

Distinguish:

- our service accepted and queued a notification;
- the external provider actually delivered a message to the end user.

The latter often cannot be strictly guaranteed by the provider API.

---

## 24. PostgreSQL indexes

Query-driven indexes:

- partial `(next_attempt_at, created_at)` where status in pending/retry_wait;
- `(event_id)` / unique inbox PK;
- `(created_at DESC, id DESC)` for admin listing;
- `(job_id, attempt_no)` for attempts;
- partial `status='dead'` only for frequent admin query.

Perform `EXPLAIN ANALYZE` for job claim on a synthetic dataset.

---

## 25. Graceful shutdown

On SIGTERM:

1. HTTP server stops accepting new requests.
2. Kafka consumer stops fetching new records.
3. Finish/commit events already persisted in DB.
4. Job claimer stops taking new jobs.
5. Workers receive a deadline to complete current delivery.
6. Unfinished `processing` jobs must be recoverable after timeout/reaper.
7. Close DB/Kafka connections.

### Stuck processing recovery

Job has `processing_started_at`/lease deadline.

Reaper moves stale `processing` back to `retry_wait` when a worker dies.

Do not regard `processing` as a permanent state.

---

## 26. Testing

### Consumer integration

- unique event -> jobs created;
- duplicate event -> no duplicate jobs;
- crash/reprocess semantics;
- invalid payload -> DLQ/error path;
- multiple events one order.

### Worker unit/integration

- success;
- timeout -> retry;
- 429 -> retry at correct time;
- 400 permanent -> dead/no retry;
- max attempts -> dead;
- provider idempotency key stable across retries.

### Concurrency

- multiple workers do not claim same job;
- `SKIP LOCKED` distributes batch;
- no race in worker pool;
- graceful cancellation;
- stuck-processing reaper.

### Kafka tests

Kafka service/container can be started in CI only for integration stage. Ordinary `go test ./...` must not require Kafka.

### Load test

Measure separately:

- event ingest throughput;
- jobs/sec worker throughput with fake provider;
- behavior with provider latency 2s;
- queue growth/backpressure.

Do not chase attractive RPS numbers without documenting hardware/test profile.

---

## 27. Architecture layout

```text
cmd/notification-service/main.go
internal/
  domain/
    notification/
  application/
    ingest/
    delivery/
    retry/
    admin/
    ports/
  infrastructure/
    postgres/
    kafka/
    provider/email/
    provider/telegram/
    observability/
  transport/http/
  worker/
  config/
migrations/
api/openapi.yaml
templates/
docs/
```

Consumer lifecycle and delivery workers should be separate components in one MVP binary. Do not split them into separate deployable services yet.

---

## 28. CI/CD

```text
format/imports
-> vet
-> golangci-lint
-> unit tests
-> race tests
-> PostgreSQL integration tests
-> Kafka integration tests
-> build
-> docker build
```

Additionally:

- migrations smoke;
- template validation;
- OpenAPI lint;
- small load/smoke test.

---

## 29. Documentation / ADR

README:

1. event flow diagram;
2. guarantees table/description;
3. deduplication algorithm;
4. worker/retry flow;
5. crash windows;
6. DLQ semantics;
7. Kafka partition strategy;
8. local demo;
9. metrics/dashboard;
10. known limitations.

ADR:

```text
ADR-001 Kafka at-least-once model
ADR-002 durable jobs instead of send-in-consumer
ADR-003 inbox deduplication
ADR-004 PostgreSQL SKIP LOCKED worker queue
ADR-005 provider idempotency/crash window
ADR-006 retry + DLQ policy
```

---

## 30. Development phases

### Phase 0 — skeleton

- Go service;
- Postgres;
- Kafka;
- config/health;
- CI.

### Phase 1 — consume and persist

- event schema;
- Kafka consumer;
- `consumed_events`;
- notification jobs;
- duplicate-event tests.

### Phase 2 — email worker

- claim jobs;
- Mailpit adapter;
- success/failure state;
- attempts.

### Phase 3 — retry/DLQ

- error classification;
- backoff+jitter;
- dead jobs;
- Kafka poison-message path;
- manual retry.

### Phase 4 — concurrency/recovery

- bounded worker pool;
- `SKIP LOCKED`;
- per-provider limit;
- leases/reaper;
- graceful shutdown;
- race tests.

### Phase 5 — production quality

- metrics/traces;
- admin API;
- frontend;
- OpenAPI;
- load test report.

**Interview-ready.**

### Stretch

- Telegram real adapter;
- user preferences;
- scheduled notifications;
- template localization;
- ClickHouse delivery analytics;
- Kubernetes/Helm;
- multiple consumer topics/schemas.

---

## 31. Definition of Done

- Kafka event creates durable job;
- duplicate event does not create duplicate job;
- offset commit happens after durable local commit;
- provider outage does not directly block Kafka ingestion;
- retries have backoff+jitter;
- permanent errors do not retry indefinitely;
- dead jobs are visible and manually retriable;
- workers run concurrently and do not claim one job twice;
- stuck processing is recoverable;
- graceful shutdown works;
- `go test -race` passes;
- consumer lag/job age/provider latency are observable;
- Mailpit demo is reproducible;
- README honestly describes delivery guarantees.

---

## 32. What not to do

- do not send email directly in Kafka consumer as final architecture;
- do not enable auto-commit before durable processing;
- do not treat duplicates as a Kafka error;
- do not solve deduplication with an in-memory map;
- do not retry without a limit;
- do not create a goroutine per message without bounded concurrency;
- do not hold DB transaction during network send;
- do not claim exactly-once email delivery;
- do not add RabbitMQ + Kafka simultaneously;
- do not add Redis if Postgres job queue solves the problem;
- do not build a visual email constructor.

---

## 33. What to defend in an interview

1. Topic, partition, offset, broker.
2. Consumer group.
3. How is a partition chosen?
4. Where does Kafka guarantee ordering?
5. What is consumer lag?
6. At-most-once / at-least-once / exactly-once.
7. Delivery vs processing semantics.
8. Why are duplicates normal in at-least-once?
9. When to commit an offset?
10. Auto commit trade-offs.
11. Why does an event need a unique ID?
12. How does inbox deduplication work?
13. Why is a unique DB constraint more important than an in-memory check?
14. What happens when DB commit succeeds and offset commit fails?
15. What happens when offset commit succeeds before DB commit?
16. What is Transactional Outbox at the producer?
17. Why do producer outbox + consumer inbox not guarantee an exactly-once external side effect?
18. Crash window after successful provider send.
19. Why provider idempotency key?
20. Retryable vs permanent errors.
21. Exponential backoff and jitter.
22. DLQ and poison message.
23. Why must a consumer not block on SMTP for 10 seconds?
24. Worker pool and backpressure.
25. Why is a bounded channel better than unlimited goroutines?
26. How to avoid a data race?
27. What does `FOR UPDATE SKIP LOCKED` do?
28. Why not hold a lock during a network call?
29. How to recover a stuck processing job?
30. How does graceful shutdown interact with Kafka offsets/jobs?
31. How to scale a consumer horizontally?
32. Why do partitions limit parallelism?
33. How to scale delivery workers independently of ingestion?
34. Which metrics reveal provider degradation?
35. Which SLOs make sense for an async service?

---

## 34. Demo scenario

1. Start Kafka/Postgres/Mailpit/service.
2. Send `order.paid.v1`.
3. Show event in `consumed_events`.
4. Job appears and email is visible in Mailpit.
5. Send the same `event_id` again — no second email/job.
6. Enable fake provider mode `500`.
7. Show retry schedule and attempts.
8. Wait for dead state or accelerate demo policy.
9. Manual retry after provider recovers.
10. Start multiple workers and demonstrate `SKIP LOCKED`.
11. Open Grafana: consumer lag, pending age, delivery latency, errors.
12. Show trace/correlation by event_id.

---

## 35. Sources and rationale

### Supplied Ozon materials

Especially important:

- `Конвенции _ микросервисы` — interfaces, error handling, tests, prohibition of network calls inside open DB transactions;
- `Стабильность микросервисов` — consumer lag as SLI, error rate/latency;
- `System_Design_interviewer.md` — message delivery guarantees, idempotency, Transactional Outbox, choosing async communication;
- `GO_interviewer.md` — concurrency/races, metrics, production diagnostics;
- `databases_non_de_interviewer.md` — PostgreSQL locks, indexes, plans;
- `Конвенции _ Golang` — testing/linters/current Go discipline.

### Public sources

- Apache Kafka documentation: https://kafka.apache.org/documentation/
- Kafka design / transactions: https://kafka.apache.org/41/design/design/
- PostgreSQL `SELECT ... SKIP LOCKED`: https://www.postgresql.org/docs/current/sql-select.html
- OpenTelemetry Go: https://opentelemetry.io/docs/languages/go/
- Prometheus instrumentation: https://prometheus.io/docs/practices/instrumentation/
- Prometheus histograms: https://prometheus.io/docs/practices/histograms/
- Ozon Tech public stack: https://habr.com/ru/companies/ozontech/profile/

---

## 36. Instructions for a new conversation

1. First establish which phase the code is in from actual repository state.
2. Do not simplify delivery semantics to "Kafka delivers once."
3. For any consumer-flow change, ask: **exactly when is the offset committed and what is already durable?**
4. Check every worker-flow change for crash window, duplicate send and stuck job.
5. Concurrency code must be checked with race detector and shutdown path.
6. Do not add Redis/ClickHouse/RabbitMQ without a real reason.
7. During code review separately check idempotency, retry classification, backpressure, transaction duration and observability.
8. The user must understand the mechanism, so provide code in portions with explanations of trade-offs.
