# URL Shortener + Analytics — Go Backend / Ozon Tech portfolio project

> [Русский оригинал](04_url_shortener.md) · English translation. This is a specification, not a claim that the service is already deployed.

> **Purpose of this file:** a standalone source of truth for a separate URL Shortener conversation. This is a small service whose primary value is the hot read path, Redis cache, cache stampede, singleflight, rate limiting, key generation, performance measurement and eventual analytics.

## 1. Why this project exists

URL Shortener should deliberately be smaller than Order/Auth/Notification, but technically challenging.

It demonstrates:

- high-frequency read path;
- Redis caching;
- cache-aside and invalidation;
- negative caching;
- cache stampede and `singleflight`;
- generation of short unique keys;
- PostgreSQL indexes;
- rate limiting;
- Go concurrency;
- asynchronous analytics batching;
- profiling/benchmarks/load tests;
- trade-off between durability and latency.

Do not turn this project into a Bitly clone with hundreds of features.

---

## 2. Positioning

**Repository:** `url-shortener`

**Canonical service name:** `url-shortener`

**GitHub description:**

> High-performance URL shortener in Go with PostgreSQL, Redis cache-aside, singleflight stampede protection, rate limiting, asynchronous batched analytics, OpenTelemetry and reproducible load tests.

### Main technical theme

**Read performance + caching + concurrency**, not link CRUD.

---

## 3. Stack

### Backend

- Go 1.27.x+;
- `net/http` + `chi`;
- PostgreSQL;
- `pgx/v5`;
- Redis;
- `golang.org/x/sync/singleflight`;
- `log/slog`;
- OpenTelemetry;
- Prometheus/Grafana;
- OpenAPI for management API.

> Internal Ozon platform libraries in supplied materials are not pet-project dependencies. The service must run for any interviewer on a public OSS stack; transfer engineering principles from internal conventions, not corporate infrastructure.

### Frontend — minimal

Vue 3 + TypeScript:

- create short link;
- copy short URL;
- list own links;
- enable/disable/delete;
- dashboard clicks by day/referrer/device category.

### Infrastructure

Docker Compose:

- url-shortener;
- PostgreSQL;
- Redis;
- Prometheus/Grafana.

Kafka and ClickHouse are **not needed** in core. ClickHouse is only an optional analytics stretch after completing the project.

---

## 4. Functional scope

### Link management

- create a short link;
- optional custom alias;
- optional expiration;
- obtain metadata;
- list a user's links;
- disable/enable;
- delete logically;
- obtain analytics summary.

### Redirect

```text
GET /{code}
-> 302/307 redirect to original URL
```

Prefer `302 Found` for normal mutable short URL semantics and explain the difference from 301/307/308.

### Analytics

Track at least:

- clicks total;
- clicks by day;
- referrer domain;
- coarse user-agent/device category;
- optional country only if it does not require external GeoIP complexity.

Do not store unnecessary personal data/IP without a need.

---

## 5. API

Management API:

```text
POST   /api/v1/links
GET    /api/v1/links/{id}
GET    /api/v1/links
PUT    /api/v1/links/{id}
DELETE /api/v1/links/{id}
GET    /api/v1/links/{id}/analytics
GET    /health/live
GET    /health/ready
GET    /metrics
GET    /swagger.json
```

Hot redirect path:

```text
GET /{code}
```

Keep the redirect endpoint short and separate its handler from heavy management/auth logic.

### Create request

```json
{
  "url": "https://example.com/some/long/path",
  "custom_alias": "docs",
  "expires_at": "2026-12-31T00:00:00Z"
}
```

`custom_alias` is optional.

### Response

```json
{
  "id": "uuid",
  "code": "Ab3xP9qK",
  "short_url": "https://s.example/Ab3xP9qK",
  "url": "https://example.com/some/long/path",
  "expires_at": "...",
  "created_at": "..."
}
```

---

## 6. URL validation

Allow at least:

```text
http
https
```

Reject/filter:

- `javascript:`;
- `data:`;
- malformed URLs;
- excessively long URLs;
- control characters.

### SSRF nuance

The redirect service itself **does not make server-side requests to the target URL**, so classic SSRF through the target is absent.

If preview/title fetching appears later, that is an SSRF-sensitive feature and requires separate defenses. Do not add preview to MVP.

---

## 7. Short code generation

### Recommended approach

Random fixed-length base62 code from `crypto/rand`.

Alphabet:

```text
0-9 A-Z a-z
```

MVP length: 8 characters.

Key space (original example: approximately 218 trillion combinations):

```text
62^8 ≈ 218 триллионов комбинаций
```

### Algorithm

1. Generate a cryptographically random code.
2. Attempt `INSERT`.
3. Unique constraint on `code`.
4. On collision, generate again, with bounded attempts.
5. Do not use a preliminary `SELECT exists` as the sole protection — it is a race.

### Why not auto-increment -> base62 as primary approach

Advantages of sequence-based:

- no collision;
- short codes;
- simple generation.

Disadvantages:

- neighboring IDs are easy to enumerate/guess;
- centralized ID allocation;
- may reveal growth/volume.

For the portfolio, random code enables discussion of birthday paradox/collision probability and DB uniqueness.

### Custom aliases

Custom alias shares the unique namespace and is validated:

- 4–32 chars;
- alphanumeric + `-`/`_`;
- reserved words blacklist: `api`, `health`, `metrics`, `swagger.json`, etc.

---

## 8. PostgreSQL schema

### `links`

```text
id UUID PK
owner_id UUID NULL
code VARCHAR(32) NOT NULL
original_url TEXT NOT NULL
status TEXT NOT NULL
expires_at TIMESTAMPTZ NULL
created_at TIMESTAMPTZ NOT NULL
updated_at TIMESTAMPTZ NOT NULL
version BIGINT NOT NULL
```

Unique index:

```text
UNIQUE(code)
```

Owner listing index:

```text
(owner_id, created_at DESC, id DESC)
```

### `click_stats_daily`

```text
link_id UUID NOT NULL
date DATE NOT NULL
referrer_domain TEXT NOT NULL
device_type TEXT NOT NULL
clicks BIGINT NOT NULL
PRIMARY KEY(link_id, date, referrer_domain, device_type)
```

### Raw `click_events` — optional

To demonstrate batching and retention, raw events can be stored for a limited time:

```text
id BIGSERIAL
link_id UUID
occurred_at TIMESTAMPTZ
referrer_domain TEXT
device_type TEXT
```

For the first version, batch upsert of aggregate stats is enough.

---

## 9. Redirect hot path

Target algorithm:

```text
GET /{code}
  -> validate code shape
  -> Redis GET link:{code}
      HIT:
        validate active/expiry from cached object
        enqueue analytics event non-blocking/bounded
        redirect
      MISS:
        singleflight(code)
          -> PostgreSQL SELECT
          -> cache positive/negative result
        enqueue analytics
        redirect / 404/410
```

### Goal

On a cache hit, redirect must not query PostgreSQL.

---

## 10. Cache-aside

Redis key:

```text
link:{code}
```

Cached value:

```json
{
  "url": "https://...",
  "status": "active",
  "expires_at": "...",
  "version": 7
}
```

### TTL

```text
cache TTL = min(configuredTTL, time_until_link_expiration)
```

For a non-expiring link, use normal configured TTL, e.g. 10–30 minutes.

### Update/delete

Primary pattern:

```text
1. update PostgreSQL
2. commit
3. invalidate Redis key
```

If invalidation fails, TTL bounds the stale window. For a stricter pattern, outbox/cache invalidation event/versioning is stretch.

### Why DB first

Database is the source of truth. Do not update only cache successfully and then lose the change.

---

## 11. Cache stampede and singleflight

Scenario:

- popular link absent from cache;
- 5,000 requests arrive simultaneously;
- all go to PostgreSQL;
- DB receives a spike.

Within one process use `singleflight.Group` keyed by `code`:

```text
5000 goroutines
-> one DB lookup
-> shared result
```

### Limitation

`singleflight` works only within one instance.

With 10 replicas each may perform one request. Usually this is already a useful improvement.

Do not add distributed lock without a measurable need.

### Other topics to discuss

- request cancellation: one caller cancelled, but other callers still need the shared call;
- negative results;
- hot key;
- stale cache.

---

## 12. Negative caching

A nonexistent code can also be hot (bots/scanners).

After DB miss cache a marker:

```text
NOT_FOUND TTL 30–60s
```

Do not use a long TTL: a custom alias with that code might be created soon after the miss.

On successful alias creation, remove the negative cache key.

### Cache penetration

Negative caching reduces repeated DB queries for invalid/random codes.

---

## 13. Redis failure policy

Redirect service must not completely fail because of a Redis outage.

Policy:

```text
Redis error -> fallback PostgreSQL
```

At high load this creates a cache-failure stampede on the DB.

Mitigations:

- singleflight;
- DB pool cap;
- timeout;
- circuit/bulkhead thinking;
- alert;
- load-shedding/rate limit on saturation — stretch.

Understand that cache is an optimization, PostgreSQL is source of truth. Architecture must account for whether DB survives fallback traffic.

---

## 14. Rate limiting

Redis is used in a second justified way.

Limit at least:

- create link per user/IP;
- management mutations;
- optionally abusive invalid-code redirect patterns.

Do not rate-limit normal redirects too aggressively, or the service loses its purpose.

### Algorithm

For MVP:

- fixed window with atomic counter + TTL;

or

- token bucket/sliding window for smoother behavior.

Be able to explain:

- fixed window burst at window boundary;
- sliding window is more accurate but more expensive;
- Redis shared state is needed for horizontal scaling.

---

## 15. Analytics: a deliberate trade-off

Redirect latency must not wait for analytics writes to PostgreSQL.

### Core design

Handler sends a small event to a **bounded in-process channel**.

```text
redirect request
 -> analytics channel
 -> batching worker
 -> batch upsert PostgreSQL
```

Worker flushes:

- by batch size, e.g. 500;
- or timer, e.g. 1s;
- whichever comes first.

### Important semantics

This is **at-most-once / best-effort analytics** on process crash: in-memory events may be lost.

For click analytics this is acceptable in MVP and useful in interviews: the candidate deliberately chose latency/simplicity over durability.

### Backpressure/drop policy

Do not turn a bounded channel into a latency dependency.

If channel is full:

- drop analytics event and increment `analytics_dropped_total`;
- or use a short non-blocking timeout.

Redirect must not wait seconds due to analytics.

### Stretch durability

If exact statistics are required:

```text
redirect -> Kafka
Kafka -> analytics consumer -> ClickHouse/Postgres
```

But this is a separate complexity tier, and Notification Service already demonstrates Kafka.

---

## 16. Batching in Go

Worker should demonstrate careful concurrency implementation:

```text
select {
case ev := <-ch:
    append batch
    if len(batch) >= maxBatch { flush() }
case <-ticker.C:
    if len(batch) > 0 { flush() }
case <-ctx.Done():
    final flush with deadline
}
```

Preallocate batch capacity.

Do not append to a shared slice from several goroutines without synchronization. One batching goroutine owns the batch slice — a simple ownership model.

This directly demonstrates KISS and absence of data races.

---

## 17. Analytics aggregation SQL

Aggregate batch in memory by key:

```text
(link_id, date, referrer_domain, device_type) -> count
```

Then multi-row upsert:

```sql
INSERT ...
ON CONFLICT (...)
DO UPDATE SET clicks = click_stats_daily.clicks + EXCLUDED.clicks;
```

For larger volume compare:

- individual INSERT;
- multi-row batch;
- `COPY` + merge — stretch.

Produce benchmark/report rather than choosing the fastest without measurement.

---

## 18. Analytics parsing

### Referrer

Store only normalized domain, not full URL query, to avoid collecting unnecessary sensitive parameters.

### User-Agent

Use coarse categories:

```text
mobile
desktop
bot
unknown
```

Do not build a perfect device detection engine.

### IP

Core analytics does not require storing raw IP.

If rate limiter uses IP, Redis key is short-lived. Avoid high-cardinality IP labels in telemetry.

---

## 19. Cache invalidation race

Classic race:

```text
reader cache miss
reader DB gets old v1
writer DB writes v2 + invalidate
reader populates cache with v1
```

At minimum **understand** this problem.

### Options

- version in cached object and compare/set logic;
- delayed double delete;
- write-through/event-driven cache update;
- short TTL + accept eventual inconsistency;
- serialize population/update per key;
- Redis Lua/CAS-like version check.

Core solution may be version field + short TTL + documented eventual consistency. Stretch — version-aware cache population.

Do not pretend `update DB -> DEL cache` eliminates all races.

---

## 20. Expiration and disabled links

Redirect behavior:

```text
active + not expired -> redirect
expired -> 410 Gone or 404, выбрать policy
 disabled/deleted -> 404/410 according to API policy
```

For privacy it is often better not to expose unnecessary distinctions to public callers. Return one `404` for an unavailable link, while management API shows exact status.

Store status/expiry in cache so validation does not require DB access.

---

## 21. Pagination

Management list uses keyset pagination:

```text
ORDER BY created_at DESC, id DESC
```

Cursor `(created_at, id)`.

Do not use deep OFFSET as primary design.

---

## 22. Architecture layout

```text
cmd/url-shortener/main.go
internal/
  domain/link/
  application/
    links/
    redirect/
    analytics/
    ports/
  infrastructure/
    postgres/
    redis/
    observability/
  transport/http/
  worker/analytics/
  config/
migrations/
api/openapi.yaml
docs/
benchmarks/
```

### Interfaces

Justified:

```text
LinkRepository
LinkCache
CodeGenerator
AnalyticsSink/Recorder
RateLimiter
Clock
```

No generic repository needed.

---

## 23. HTTP correctness

### Redirect code

Choose and document:

- `302` — browser may change method semantics; familiar for shorteners;
- `307` — preserves method;
- `301/308` — permanent cache behavior can make destination updates difficult.

For MVP: `302` for GET-only public redirect is practical.

### Headers

- `Location`;
- reasonable `Cache-Control`, avoiding permanent client caching if destination can change;
- management JSON `Content-Type: application/json`.

### Timeouts

HTTP server has explicit read/write/idle/header timeouts.

---

## 24. Observability

### Redirect metrics

- redirect requests/sec;
- success/not_found/expired/disabled;
- latency histogram;
- cache hit/miss/error;
- cache hit ratio;
- DB fallback count;
- singleflight shared calls;
- code generation collisions;
- rate-limit rejects.

### Analytics

- channel depth;
- events queued;
- events dropped;
- batch size histogram;
- flush latency;
- flush errors.

### DB/Redis

- latency;
- pool usage;
- errors.

### Go runtime

- goroutines;
- GC pause/heap;
- allocations where relevant.

### Tracing

Redirect trace:

```text
HTTP
 -> Redis
 -> (miss) singleflight
      -> PostgreSQL
 -> enqueue analytics
```

Sample traces rather than tracing 100% of high-RPS production traffic. For demo, 100% is acceptable.

---

## 25. Performance work

This project must include `docs/performance.md`.

### Benchmark stages

1. Redirect from PostgreSQL without Redis.
2. Redis cache hit.
3. Concurrent cache miss without singleflight.
4. Concurrent miss with singleflight.
5. Analytics sync write vs async batch.
6. Service with Redis outage fallback.

### Load test

Use k6/vegeta/hey.

Report must include:

- machine;
- Docker/native;
- concurrency;
- duration;
- dataset/cache warmness;
- RPS;
- p50/p90/p95/p99;
- error rate;
- CPU/memory;
- DB/Redis load.

Do not claim 100k RPS in README unless reproducible.

### Profiling

Under load use `pprof`:

- CPU profile;
- heap;
- goroutines;
- allocations.

At least one real before/after optimization with evidence.

---

## 26. Hot keys

A very popular short URL becomes a hot key.

Redis usually handles this well, but in a large distributed system questions arise:

- network/Redis node saturation;
- replica reads;
- local in-process L1 cache;
- consistent hashing/sharding;
- CDN/edge caching.

For a pet project this is **discussion/stretch**, not mandatory implementation.

Add a tiny L1 cache only after measurement; otherwise Redis is enough.

---

## 27. Consistent hashing — conceptual stretch

Be able to explain without necessarily implementing a production cluster:

- ordinary `hash(key) % N` massively remaps keys when N changes;
- consistent hashing reduces the share of remapped keys;
- applied in client-side sharding/cache nodes.

A small separate benchmark/demo package is possible, but do not pollute the main architecture.

---

## 28. Reliability

### PostgreSQL unavailable

- cached known link can continue redirect on cache hit if allowed by policy;
- cache miss -> fail fast with 5xx/503-like public policy;
- do not hang on long DB timeout.

### Redis unavailable

- fallback DB;
- singleflight;
- metric/alert;
- bounded DB pool.

### Analytics DB error

- redirect continues working;
- batch may perform bounded retries;
- under full buffer pressure analytics events may be dropped according to documented policy.

This demonstrates prioritizing critical path over secondary analytics.

---

## 29. Testing

### Unit

- code generator alphabet/length;
- URL validation;
- expiration;
- reserved aliases;
- cache result interpretation;
- analytics batching aggregation.

### Property/fuzz

Good fuzz candidates:

- arbitrary URL parser inputs;
- short code validation;
- cursor decode.

### Integration

PostgreSQL:

- unique collision;
- indexes/query behavior;
- keyset pagination;
- analytics upsert.

Redis:

- cache hit/miss;
- TTL;
- negative cache;
- invalidation;
- rate limit.

### Concurrency

- 100 goroutines same cold code -> DB lookup count ~1 per instance with singleflight;
- analytics batching no race;
- channel saturation/drop policy;
- graceful shutdown flush.

### Race

```text
go test -race ./...
```

---

## 30. CI/CD

```text
format/imports
-> vet
-> golangci-lint
-> unit tests
-> race tests
-> Postgres/Redis integration
-> build
-> docker build
-> small benchmark regression/smoke (не flaky hard threshold)
```

Prefer a separate workflow/manual job for load testing.

---

## 31. Documentation / ADR

README:

- architecture diagram;
- redirect critical path;
- cache strategy;
- singleflight diagram;
- code-generation math;
- analytics loss semantics;
- load test summary;
- dashboards;
- known limitations.

ADR:

```text
ADR-001 random base62 codes
ADR-002 PostgreSQL as source of truth + Redis cache-aside
ADR-003 singleflight stampede protection
ADR-004 best-effort in-process analytics
ADR-005 cache invalidation consistency model
ADR-006 Redis outage fallback policy
```

---

## 32. Development phases

### Phase 0 — skeleton

- Go HTTP service;
- Postgres;
- migrations;
- create/get/redirect baseline;
- tests/CI.

### Phase 1 — correct link model

- random code;
- unique collision handling;
- custom alias;
- expiry/disable;
- management list/keyset.

### Phase 2 — Redis

- cache-aside;
- invalidation;
- TTL;
- negative cache;
- Redis failure fallback.

### Phase 3 — concurrency/performance

- singleflight;
- metrics;
- rate limiter;
- concurrent tests;
- pprof/load baseline.

### Phase 4 — analytics

- bounded channel;
- batching worker;
- daily aggregate;
- dropped-event metric;
- graceful final flush.

### Phase 5 — production quality

- OpenTelemetry;
- Grafana;
- OpenAPI;
- frontend;
- performance report;
- ADR/README.

**Interview-ready.**

### Stretch

- durable analytics Kafka pipeline;
- ClickHouse analytics;
- L1 cache;
- consistent-hash cache shard demo;
- Kubernetes/Helm;
- QR generation frontend-only;
- abuse/phishing reputation service discussion.

---

## 33. Definition of Done

- create + redirect + management work;
- code generation uses `crypto/rand` and DB unique constraint;
- Redis cache-aside works;
- negative caching exists;
- update/delete invalidates cache;
- Redis outage fallback tested;
- singleflight reduces duplicate DB reads on cold hot-key;
- distributed rate limiter through Redis;
- analytics does not increase critical redirect latency through synchronous DB writes;
- analytics batching bounded and observable;
- `go test -race` passes;
- reproducible load test;
- p95/p99 present in report;
- Grafana shows cache hit ratio/redirect latency/errors;
- README honestly describes eventual/stale/loss trade-offs.

---

## 34. What not to do

- do not add Kafka to core just for the CV;
- do not write your own Redis;
- do not use distributed lock for every redirect;
- do not use SELECT-before-INSERT as uniqueness guarantee;
- do not write analytics synchronously in critical path;
- do not launch a goroutine per click without a bound;
- do not store raw IP/referrer query without reason;
- do not add Elasticsearch;
- do not shard PostgreSQL before benchmarking;
- do not split redirect/api/analytics into microservices initially;
- do not optimize without profiling/measurement.

---

## 35. What to defend in an interview

1. Why random Base62?
2. How many combinations for 8 chars?
3. Birthday paradox and collision probability.
4. Why is DB unique constraint the final guarantee?
5. Why does `SELECT exists` before INSERT not protect against race?
6. UUID vs sequence vs random short code.
7. Cache-aside.
8. Differences between write-through/write-back/read-through.
9. Cache invalidation.
10. Eventual consistency cache.
11. Classic stale-population race.
12. TTL trade-off.
13. Negative caching/cache penetration.
14. Cache stampede.
15. How does singleflight work?
16. Why is singleflight not distributed?
17. Is distributed lock needed?
18. What happens on Redis outage?
19. Can DB handle a cache miss storm?
20. Hot key.
21. Consistent hashing.
22. Rate limiting algorithms.
23. Atomic INCR+expiry issue.
24. Why can analytics be lost?
25. At-most-once vs at-least-once for analytics.
26. Bounded channel/backpressure.
27. Why is shared slice append from goroutines dangerous?
28. How does batching reduce DB overhead?
29. Why is average latency worse than p95/p99?
30. Histogram vs summary in Prometheus.
31. How to read cache hit ratio?
32. How to find a bottleneck with pprof?
33. How to distinguish DB, Redis, CPU or network bottleneck?
34. Which indexes does the links table need?
35. Why is large OFFSET bad?
36. What does EXPLAIN ANALYZE show?
37. How would architecture change at 1M RPS?
38. When are CDN/L1 cache/sharding needed?
39. How to avoid losing critical redirect availability due to analytics?
40. What exactly does a load test prove and not prove?

---

## 36. Demo scenario

1. Create a short link.
2. First redirect -> Redis miss + PostgreSQL.
3. Second redirect -> cache hit.
4. Grafana shows hit/miss.
5. Delete Redis key.
6. Launch hundreds of concurrent requests for one code.
7. Demonstrate singleflight and small number of DB queries.
8. Disable Redis -> redirects continue through PostgreSQL.
9. Enable analytics provider slowdown/DB slowdown -> redirect latency remains almost unchanged while dropped/queued metrics increase according to policy.
10. Open analytics dashboard.
11. Show cache-off vs cache-on performance report.

---

## 37. Sources and rationale

### Supplied Ozon materials

- `GO_interviewer.md` — singleflight, concurrency/data races, service metrics, production diagnostics, batching-related thinking;
- `System_Design_interviewer.md` — cache strategies, invalidation races, consistent hashing, idempotency/system design;
- `databases_non_de_interviewer.md` — PostgreSQL indexes/query plans/vacuum/connections;
- `Конвенции _ Golang` — KISS/YAGNI, test/race/linters, capacity;
- `Конвенции _ микросервисы` — REST, errors, tests, observability;
- `Стабильность микросервисов` — error rate/response-time quantiles/SLI-SLO.

### Public sources

- Redis rate limiter: https://redis.io/docs/latest/develop/use-cases/rate-limiter/
- Redis `INCR`: https://redis.io/docs/latest/commands/incr/
- Redis Sorted Sets: https://redis.io/docs/latest/develop/data-types/sorted-sets/
- PostgreSQL docs: https://www.postgresql.org/docs/current/
- PostgreSQL partial indexes: https://www.postgresql.org/docs/current/indexes-partial.html
- Prometheus histograms: https://prometheus.io/docs/practices/histograms/
- OpenTelemetry Go: https://opentelemetry.io/docs/languages/go/
- Go release history: https://go.dev/doc/devel/release
- Ozon Tech public stack: https://habr.com/ru/companies/ozontech/profile/

---

## 38. Instructions for a new conversation

1. First establish current phase and inspect actual code.
2. Do not optimize before a correct baseline implementation and measurement.
3. For each cache change check miss/hit/invalidation/expiry/failure paths.
4. For each concurrency change check race detector, ownership and shutdown.
5. Require benchmark/load-test evidence for every performance claim.
6. Do not add Kafka/ClickHouse/sharding before interview-ready core.
7. During code review separately check critical redirect path, Redis fallback, DB query count, stale-cache races, bounded analytics and metric cardinality.
8. The user must understand optimization reasons independently; provide code iteratively and explain exactly what is being measured.
