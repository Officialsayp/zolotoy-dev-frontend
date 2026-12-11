# Auth Service — Go Backend / Ozon Tech portfolio project

> [Русский оригинал](02_auth_service.md) · English translation. This is a specification, not a claim that the service is already deployed.

> **Purpose of this file:** a standalone technical specification and source of truth for a separate Auth Service conversation. The goal is to demonstrate security engineering, sessions, JWT, Redis, PostgreSQL, rate limiting and a carefully designed API, not to write a Keycloak equivalent.

## 1. Why this project exists

Auth Service should cover the backend skills demonstrated less strongly by Order Service: authentication/authorization, cryptographically secure tokens, password hashing, session lifecycle, revocation, replay detection, rate limiting and security-oriented testing.

The main value is not "I can issue a JWT", but understanding why a stateless access token still requires stateful solutions around refresh tokens, logout and session compromise.

### What the project must demonstrate

- secure password storage;
- well-designed access/refresh token model;
- refresh token rotation and reuse detection;
- logout/revocation;
- RBAC;
- Redis rate limiter;
- PostgreSQL schema and transactions;
- audit trail;
- threat modeling;
- security headers/cookies;
- negative-scenario testing;
- observability without secret leakage.

---

## 2. Positioning

**Repository:** `auth-service`

**Canonical service name:** `auth-service`

**GitHub description:**

> Authentication service in Go with Argon2id password hashing, short-lived JWT access tokens, rotating refresh-token sessions, replay detection, RBAC, Redis rate limiting, PostgreSQL and security-focused tests.

### Scope

Implement first-party authentication for the author's own applications.

Do not implement:

- full OAuth 2.0 Authorization Server;
- social login;
- SAML;
- passkeys/WebAuthn in MVP;
- complex enterprise IAM panel;
- recovery through dozens of channels.

OAuth/OIDC standards provide security practices, but the project remains compact.

---

## 3. Stack

### Backend

- Go 1.27.x+;
- `net/http` + `chi`;
- PostgreSQL;
- `pgx/v5`;
- Redis;
- Argon2id (`golang.org/x/crypto/argon2`);
- JWT library with explicit algorithm/issuer/audience validation;
- Ed25519 or RSA signing keys; prefer Ed25519 for compact keys and simplicity;
- OpenAPI;

> The supplied internal Ozon Go conventions mention the platform RPC framework `scratch`. It is not a goal of this portfolio project: public `net/http`/`chi` tools are deliberately used so the repository is reproducible outside corporate infrastructure.
- `log/slog`;
- Prometheus/OpenTelemetry.

### Frontend — minimal

Vue 3 + TypeScript:

- register/login;
- profile;
- list of active sessions/devices;
- revoke one session;
- logout all;
- example of an `admin`-only page.

### Infrastructure — minimal

Docker Compose:

- auth-service;
- PostgreSQL;
- Redis;
- Prometheus/Grafana — interview-ready.

---

## 4. Threat model

Create `docs/threat-model.md` before writing code.

Minimum threats:

1. user database leak;
2. credential stuffing/brute force;
3. stolen access token;
4. stolen refresh token;
5. replay of an old refresh token;
6. token fixation/session hijacking;
7. XSS and browser token theft;
8. CSRF if refresh token is stored in a cookie;
9. privilege escalation via forged role claim;
10. user enumeration through login endpoint;
11. token leakage in logs/traces;
12. weak/insecure randomness;
13. stale signing key / key rotation;
14. rate-limit bypass when scaling horizontally.

Describe mitigations and residual risks for each threat.

---

## 5. User model

### `User`

```text
ID
Email
Status
Roles[]
CreatedAt
UpdatedAt
```

Status:

```text
active
blocked
```

Define email case normalization consistently. Do not scatter `strings.ToLower` across handlers; use one normalization policy.

### Credentials

Passwords are a separate concept from User profile.

```text
UserID
PasswordHash
PasswordChangedAt
```

Never log a password, encrypt it for later recovery or store it in plaintext.

---

## 6. Password hashing

Primary algorithm — **Argon2id**.

Store the hash in a self-describing PHC-like string with parameters:

```text
$argon2id$v=19$m=...,t=...,p=...$salt$hash
```

### Minimum baseline

Follow the current OWASP Password Storage Cheat Sheet. At the time of research OWASP recommends Argon2id with approximately 19 MiB memory, 2 iterations and parallelism 1 as one acceptable baseline profile.

Do not copy parameters forever. At application startup/benchmarking, choose a work factor so login is sufficiently expensive for an attacker and acceptable for the server.

### Required properties

- cryptographically secure random salt;
- constant-time comparison of the result;
- maximum input length for DoS protection without an unnecessarily small limit;
- ability to rehash after parameter changes;
- do not normalize a password in a way that reduces entropy.

### Prohibited

- SHA-256/MD5 as a password hash;
- custom salt algorithm;
- reversible password encryption;
- logging hash/salt;
- silent truncation.

---

## 7. Token model

### Access token

Short-lived JWT.

Recommended project TTL: **10–15 minutes**.

Minimum claims:

```text
iss  issuer
aud  intended API/resource
sub  user ID
exp  expiration
iat  issued at
jti  token ID
roles/scopes — только действительно нужные права
```

Explicitly validate:

- signature;
- allowed algorithm;
- issuer;
- audience;
- expiration;
- not-before if used;
- user/session status where policy requires it.

JWT payload is not secret. Do not put password hash, unnecessary email, personal information or internal security flags in it.

### Refresh token

**Opaque random token**, not JWT.

Example: 32–64 bytes from `crypto/rand`, sent to the client in base64url.

Store only the **refresh token hash** in the DB so a database leak does not automatically produce ready-to-use bearer credentials.

### Why access JWT + opaque refresh

- access token can be verified locally without querying the DB for every API request;
- refresh token remains stateful and controllable;
- logout/revocation/rotation operate on session state;
- refresh token compromise can be detected.

---

## 8. Session model and refresh token rotation

Each login creates a session/grant.

```text
Session
- ID
- UserID
- FamilyID
- CurrentRefreshTokenHash
- UserAgentHash / DeviceLabel
- IPPrefix / LastIP (опционально, аккуратно с privacy)
- CreatedAt
- LastUsedAt
- ExpiresAt
- RevokedAt
- RevokeReason
```

### Refresh flow

```text
client sends refresh token T1
-> find session/token hash
-> validate active + expiry
-> rotate
   T1 becomes used/invalid
   issue T2
-> return new access token + T2
```

### Reuse detection

If the already-used T1 appears again:

- treat it as potential replay/compromise;
- revoke the entire token family/session family;
- require a new login;
- record a security audit event.

This is a central element of the project. RFC 9700 explicitly describes refresh token rotation as a replay detection mechanism for public clients.

### Logout

- `logout current` — revoke current session;
- `logout all` — revoke all sessions of the user;
- access token may remain valid until its short `exp` if no blacklist is introduced.

### Access token blacklist — not MVP

Do not perform a Redis lookup on each access request solely for instantaneous logout. Short access TTL + stateful refresh session is a reasonable trade-off.

Implement a blacklist only as stretch and compare its cost.

---

## 9. API

```text
POST   /api/v1/auth/register
POST   /api/v1/auth/login
POST   /api/v1/auth/refresh
POST   /api/v1/auth/logout
POST   /api/v1/auth/logout-all
GET    /api/v1/me
GET    /api/v1/me/sessions
DELETE /api/v1/me/sessions/{session_id}
GET    /api/v1/admin/example
GET    /.well-known/jwks.json      # если выбран RSA/EdDSA public key distribution
GET    /health/live
GET    /health/ready
GET    /metrics
GET    /swagger.json
```

### Register

```json
{
  "email": "user@example.com",
  "password": "..."
}
```

The response must not return password-related data.

### Login

Do not expose an overly detailed distinction to external clients:

```text
"user not found"
"password wrong"
```

Prefer one `invalid credentials` response to avoid facilitating enumeration.

### Token response

For a non-browser client, JSON is acceptable:

```json
{
  "access_token": "...",
  "token_type": "Bearer",
  "expires_in": 900,
  "refresh_token": "..."
}
```

For the browser demo prefer refresh token in an `HttpOnly; Secure; SameSite` cookie and access token in application memory. Describe the specific choice in an ADR with CSRF/XSS trade-offs.

---

## 10. RBAC

Roles:

```text
user
admin
```

Sufficient for MVP.

Authorization middleware:

1. validates the access token;
2. puts `Principal` into context;
3. handler/application policy checks the required role/permission.

Do not scatter `if role == "admin"` across business code. Make a small policy abstraction.

### Important question

If a role changes in the DB, an old access JWT can contain the former role until `exp`.

This is a deliberate stateless-token trade-off. Options:

- short TTL;
- token version/security stamp;
- introspection/state lookup for sensitive operations.

For MVP choose a short TTL and document it explicitly.

---

## 11. PostgreSQL schema

### `users`

```text
id UUID PK
email TEXT NOT NULL
normalized_email TEXT NOT NULL
status TEXT NOT NULL
created_at TIMESTAMPTZ NOT NULL
updated_at TIMESTAMPTZ NOT NULL
```

Unique index on `normalized_email`.

### `credentials`

```text
user_id UUID PK
password_hash TEXT NOT NULL
password_changed_at TIMESTAMPTZ NOT NULL
```

### `user_roles`

```text
user_id UUID NOT NULL
role TEXT NOT NULL
PRIMARY KEY(user_id, role)
```

### `sessions`

```text
id UUID PK
family_id UUID NOT NULL
user_id UUID NOT NULL
refresh_token_hash BYTEA NOT NULL
status TEXT NOT NULL
created_at TIMESTAMPTZ NOT NULL
last_used_at TIMESTAMPTZ NOT NULL
expires_at TIMESTAMPTZ NOT NULL
revoked_at TIMESTAMPTZ NULL
revoke_reason TEXT NULL
```

Indexes:

- unique/current lookup by refresh token hash;
- `(user_id, status, created_at DESC)` for session list;
- partial index for active sessions if query plan benefits.

### `used_refresh_tokens` — two options

**A.** separate table of used-token hashes with TTL cleanup;

**B.** token lineage fields in sessions/tokens table.

A separate `refresh_tokens` table is recommended if the project should demonstrate rotation/reuse detection as clearly as possible:

```text
id
session_id
token_hash
status: active/used/revoked
parent_token_id
created_at
used_at
expires_at
```

### `audit_events`

```text
id
user_id nullable
session_id nullable
event_type
metadata JSONB
created_at
```

Do not store plaintext tokens in audit metadata.

---

## 12. Redis

Redis must have a functional justification here.

### 12.1 Rate limiting

Separate limits for:

- login by IP;
- login by account/email hash;
- register by IP;
- refresh by session/IP;
- password reset if added as stretch.

Start with fixed window/token bucket. Redis gives distributed instances a shared counter.

Counter and TTL operations must be atomic. Use an approach that does not leave permanent counters after a failure between `INCR` and `EXPIRE`.

### 12.2 Short-lived cache — optional

Public signing metadata or user status for selected read paths may be cached, but do not add caching without a measurable reason.

### 12.3 Redis unavailability

Define an explicit policy:

- fail closed for high-risk login? This can make a Redis outage an entire auth outage;
- local fallback limiter? Rate limiting is then weaker;
- fail open with an elevated security metric/alert? Higher availability, weaker protection.

For a pet project, a reasonable choice is login remaining available with a conservative local limiter, while the service emits the `distributed_rate_limiter_unavailable` metric/alert. Document the trade-off.

---

## 13. Transaction boundaries

Register:

```text
BEGIN
  insert user
  insert credentials
  insert default role
COMMIT
```

Login:

- hash verification is an expensive CPU operation performed **before** the short write transaction;
- after successful verification, create session + first refresh token atomically.

Refresh:

Rotation must be atomic:

```text
BEGIN
  lock/current token or conditional update
  ensure active
  mark old used
  insert new active token
  update session last_used_at
COMMIT
```

Two parallel refresh requests with T1: one wins; the other sees an already used token and triggers reuse policy under strict semantics. This is secure but can log the user out during legitimate double refresh (e.g. two browser tabs). In an ADR explicitly choose **strict replay detection** for educational core or a short grace/reuse window as a more UX-friendly stretch.

A mandatory concurrency test must verify the chosen semantics rather than a random race result.

---

## 14. Signing keys

### MVP

- private key loaded from environment/file secret;
- public key published in JWKS or configured in resource services;
- key ID (`kid`) present in header.

### Rotation

Stretch, but the design should allow:

- current signing key;
- previous public keys remain available until tokens signed with them expire;
- JWKS contains multiple keys;
- new `kid` used for new tokens.

Do not store private keys in the repository.

---

## 15. Architecture code layout

```text
cmd/auth-service/main.go
internal/
  domain/
    user/
    session/
  application/
    auth/
    sessions/
    authorization/
    ports/
  infrastructure/
    postgres/
    redis/
    tokens/
    password/
    observability/
  transport/http/
  config/
api/openapi.yaml
migrations/
docs/
```

### Boundaries

- `PasswordHasher` — interface so unit tests do not pay Argon2 cost;
- `TokenIssuer/Verifier` — interface;
- `SessionRepository`;
- `RateLimiter`;
- `Clock` may be injected for deterministic expiry tests.

Do not create interfaces for simple pure functions.

---

## 16. Error model

Domain/application errors:

```text
ErrInvalidCredentials
ErrUserBlocked
ErrSessionExpired
ErrSessionRevoked
ErrRefreshTokenReused
ErrForbidden
ErrRateLimited
ErrEmailAlreadyExists
```

The external API does not have to disclose the precise internal cause.

For example, both `ErrUserNotFound` and `ErrPasswordMismatch` can map to `AUTH_INVALID_CREDENTIALS`.

### Timing considerations

For an unknown user, preferably perform a dummy password hash/verify to avoid significantly differing timing from the known-user wrong-password path. Do not promise perfect side-channel protection, but understand the problem.

---

## 17. Security headers/cookies

For browser demo:

- HTTPS in production;
- `Secure`;
- `HttpOnly` for refresh cookie;
- `SameSite=Lax` or `Strict` depending on flow;
- limited `Path` for refresh endpoint if convenient;
- CORS allowlist, not `*` with credentials;
- CSRF mitigation if cookie is automatically sent by browser;
- `Cache-Control: no-store` for token responses.

Do not put JWT into URL/query parameters.

---

## 18. Tests

### Password tests

- correct password;
- wrong password;
- malformed stored hash;
- rehash-needed detection;
- unicode password;
- max input length.

### Token tests

- valid;
- expired;
- wrong issuer;
- wrong audience;
- wrong algorithm;
- unknown `kid`;
- tampered signature;
- role claims.

### Session tests

- login creates session;
- refresh rotates T1 -> T2;
- T1 cannot be used again;
- T1 reuse revokes family;
- parallel refresh race;
- logout current;
- logout all;
- expired session.

### Rate limiter

- limit reached;
- expiration/window rollover;
- concurrent calls;
- Redis unavailable policy.

### Integration

- Postgres migrations;
- unique email;
- session transaction concurrency;
- Redis integration;
- HTTP auth middleware.

### Security regression tests

- token is not logged;
- user enumeration response contract;
- RBAC bypass attempt;
- oversized body/password.

Run:

```text
go test ./...
go test -race ./...
```

---

## 19. Observability

### Metrics

HTTP:

- request rate;
- error rate;
- latency histogram.

Auth-specific:

- login success/failure count;
- refresh success/failure;
- refresh reuse detected;
- sessions created/revoked;
- rate-limit rejected requests;
- Argon2 verify latency;
- Redis latency/errors;
- PostgreSQL latency/pool;
- token verification failures by safe reason category.

### Logs

May log:

```text
request_id
trace_id
user_id (если уже известен)
session_id
operation
result
safe_error_code
```

Never:

- password;
- access token;
- refresh token;
- Authorization header;
- raw cookie;
- private key.

### Alerts/demo SLO

- abnormal login failure rate;
- high rate-limit rejects;
- refresh reuse > 0;
- Redis/DB errors;
- p95 auth latency above target.

---

## 20. CI/CD

```text
format/imports
-> vet
-> golangci-lint
-> unit tests
-> race tests
-> integration tests (Postgres + Redis)
-> build
-> docker build
-> dependency/vulnerability scan
```

Additionally:

- secret scan;
- OpenAPI lint;
- gosec/staticcheck with careful configuration.

---

## 21. Documentation / ADR

Minimum:

```text
docs/threat-model.md
docs/token-lifecycle.md
docs/session-state-machine.md
ADR-001 access-JWT + opaque-refresh
ADR-002 refresh-token rotation/reuse detection
ADR-003 refresh storage as hash
ADR-004 browser token storage strategy
ADR-005 Redis failure policy for rate limiter
ADR-006 signing key rotation model
```

README must show a login/refresh/replay sequence diagram.

---

## 22. Development phases

### Phase 0 — skeleton

- server/config;
- Postgres/Redis;
- migration framework;
- health/readiness;
- CI.

### Phase 1 — user/password

- register;
- Argon2id;
- login verification;
- user repository;
- tests.

### Phase 2 — access JWT

- issuer/verifier;
- middleware;
- `/me`;
- RBAC example.

### Phase 3 — refresh sessions

- opaque refresh token;
- session table;
- rotation;
- reuse detection;
- logout current/all;
- concurrency tests.

After Phase 3 the project is already functionally strong.

### Phase 4 — rate limiting/security hardening

- Redis limiter;
- cookie strategy;
- CORS/CSRF;
- body/time limits;
- audit events.

### Phase 5 — production quality

- metrics/tracing;
- OpenAPI;
- frontend;
- threat model;
- security regression suite.

**Interview-ready**.

### Stretch

- key rotation/JWKS;
- password reset with one-time tokens;
- email verification;
- TOTP MFA;
- WebAuthn/passkeys;
- authorization scopes/permissions;
- token introspection endpoint.

Do not take on stretch until core session security is complete.

---

## 23. Definition of Done

- registration/login work;
- password stored only as Argon2id hash;
- access JWT short-lived and validated by issuer/audience/alg/exp;
- refresh token opaque + random + hashed at rest;
- every refresh rotates the token;
- replay of old refresh token detected;
- concurrent refresh covered by a test;
- logout one/all works;
- RBAC works;
- distributed rate limiter works through Redis;
- service does not log credentials/tokens;
- `go test -race` passes;
- OpenAPI and README current;
- Grafana shows auth metrics;
- project can be launched with one command.

---

## 24. What not to do

- do not write a cryptographic algorithm yourself;
- do not store refresh token plaintext;
- do not issue a 30-day access token;
- do not store refresh token in `localStorage` as the primary browser design;
- do not trust role in request body;
- do not use Redis as the sole user database;
- do not add Kafka without an actual use case;
- do not build an OAuth provider before core completion;
- do not promise fully stateless auth while requiring logout/refresh/security.

---

## 25. What to defend in an interview

1. Authentication vs authorization.
2. Session vs token.
3. What is a JWT made of, and what exactly is signed?
4. Signature is not encryption.
5. Why must a JWT payload not be trusted without signature verification?
6. Why validate `iss` and `aud`?
7. Why is an algorithm allowlist needed?
8. Access vs refresh token.
9. Why is an access token short-lived?
10. Why is refresh token stateful?
11. Why is opaque refresh convenient?
12. Why is storing a refresh token hash better than plaintext?
13. What is refresh rotation?
14. How does reuse detection identify replay?
15. What happens with two concurrent refresh requests?
16. How does logout work if access JWT is stateless?
17. Is a blacklist needed?
18. How to rotate signing keys?
19. What are `kid`/JWKS?
20. Argon2id vs bcrypt vs SHA-256.
21. Salt vs pepper.
22. Why is slow password hashing beneficial?
23. How to choose work factor?
24. How to protect against brute force/credential stuffing?
25. Fixed window vs sliding window/token bucket limiter.
26. Why must rate limiting be distributed?
27. What to do if Redis fails?
28. XSS vs CSRF in token storage.
29. HttpOnly/Secure/SameSite.
30. How do role changes interact with an old JWT?
31. How to prevent user enumeration?
32. What must not be logged?
33. What is the project's threat model?
34. Which operations require a DB transaction?
35. Why should password hashing not be done inside a long transaction?

---

## 26. Demo scenario

1. Register user.
2. Login.
3. Call `/me` using access token.
4. Refresh T1 -> receive T2.
5. Send T1 again.
6. Show `AUTH_REFRESH_REUSE_DETECTED` and session family revocation.
7. T2 can no longer refresh after family revocation.
8. Login again.
9. Show session list.
10. Revoke a specific session.
11. Attempt admin endpoint as user -> 403.
12. Demonstrate Redis rate limiting on login brute-force in the project demo.
13. Open audit log + Grafana without revealing token values.

This is far stronger than demonstrating "obtained a JWT and called a protected endpoint."

---

## 27. Sources and rationale

### Supplied Ozon materials

Used as guidance for Go/microservice engineering, tests, errors, observability and production thinking:

- `Конвенции _ Golang`;
- `Конвенции _ микросервисы`;
- `Стабильность микросервисов`;
- `GO_interviewer.md`;
- `System_Design_interviewer.md`;
- `databases_non_de_interviewer.md`.

### Public security references

- OWASP Password Storage Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- OWASP JWT Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html
- OWASP OAuth2 Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/OAuth2_Cheat_Sheet.html
- RFC 9700, OAuth 2.0 Security Best Current Practice: https://www.rfc-editor.org/rfc/rfc9700
- Go release history: https://go.dev/doc/devel/release
- Redis rate limiting: https://redis.io/docs/latest/develop/use-cases/rate-limiter/
- OpenTelemetry Go: https://opentelemetry.io/docs/languages/go/

Importantly, this project **does not claim conformance to the OAuth 2.0/OIDC server specification**. RFC/OWASP inform specific security decisions.

---

## 28. Instructions for a new conversation

When working on this project:

1. Security correctness matters more than number of features.
2. Before advising on token storage, account for client type: browser vs API/mobile.
3. Do not recommend custom cryptography.
4. Check every refresh/session logic change for replay and concurrency.
5. Automatically treat sensitive values as prohibited in logs.
6. Finish the current phase before adding MFA/OAuth/WebAuthn.
7. In code review separately check cryptographic randomness, expiration, transaction atomicity, authorization bypass and Redis/Postgres failure modes.
8. Explain each security decision to the user rather than giving magic code.
