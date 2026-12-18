# API Conventions

> **Status:** Adopted

## Decision

| Area | Standard |
|---|---|
| Success response | **No envelope**: the body *is* the data. The HTTP status says whether it worked. |
| Lists | Always `{ "items": [...], "nextCursor": "..." }` |
| Errors | One fixed shape: **RFC 9457 Problem Details** (`application/problem+json`) |
| Pagination | **Required** on every list endpoint, cursor-based |
| Idempotency | **Required** on every POST that creates something or has side effects |
| Tracing | `X-Trace-Id` on every response |

## Response shape

**No envelope** means there is no `{ success, data, error }` wrapper around a successful response.
On failure there is no data to return, so the body is a fixed error object instead. It does not wrap anything; it is simply what an error looks like.

### ✅ Success

**Get one item**

```http
HTTP/1.1 200 OK
Content-Type: application/json
X-Trace-Id: 4bf92f3577b34da6a3ce929d0e0e4736

{
  "id": "usr_123",
  "name": "Asha Verma",
  "email": "asha@example.com",
  "createdAt": "2026-12-18T06:29:00Z"
}
```

**Get a list** (always `items` + `nextCursor`)

```http
HTTP/1.1 200 OK
X-Trace-Id: 9a1c…

{
  "items": [
    { "id": "usr_123", "name": "Asha Verma" },
    { "id": "usr_124", "name": "Ravi Kumar" }
  ],
  "nextCursor": "eyJpZCI6InVzcl8xMjQifQ"
}
```

`nextCursor: null` means this is the last page.

**Create**

```http
HTTP/1.1 201 Created
X-Trace-Id: 7d2e…

{ "id": "usr_125", "name": "Neha Shah", "createdAt": "2026-12-18T06:31:00Z" }
```

**Delete**

```http
HTTP/1.1 204 No Content
X-Trace-Id: 1f0b…
```

(no body)

### ❌ Failure (always this one shape)

**Validation error**

```http
HTTP/1.1 422 Unprocessable Content
Content-Type: application/problem+json
X-Trace-Id: 4bf92f3577b34da6a3ce929d0e0e4736

{
  "type": "https://myapp.com/errors/validation-failed",
  "title": "Validation failed",
  "status": 422,
  "code": "VALIDATION_FAILED",
  "detail": "2 fields are invalid",
  "traceId": "4bf92f3577b34da6a3ce929d0e0e4736",
  "errors": [
    { "field": "email", "code": "INVALID_FORMAT", "message": "Enter a valid email" },
    { "field": "name",  "code": "REQUIRED",       "message": "Name is required" }
  ]
}
```

**Not found**

```http
HTTP/1.1 404 Not Found
Content-Type: application/problem+json

{
  "type": "https://myapp.com/errors/not-found",
  "title": "Not found",
  "status": 404,
  "code": "USER_NOT_FOUND",
  "detail": "No user with id usr_999",
  "traceId": "c81d…"
}
```

**Server crash** (never leaks internals)

```http
HTTP/1.1 500 Internal Server Error
Content-Type: application/problem+json

{
  "type": "https://myapp.com/errors/internal",
  "title": "Something went wrong",
  "status": 500,
  "code": "INTERNAL_ERROR",
  "traceId": "e44a…"
}
```

### Error fields

| Field | For |
|---|---|
| `status` | Same as the HTTP status |
| `code` | **What the frontend checks.** Stable; never changes once released. |
| `title` / `detail` | Readable text, for developers |
| `traceId` | Shown to the user; used to search logs |
| `errors[]` | Per-field problems, used to highlight form inputs |
| `type` | A URL naming the error kind (part of the RFC 9457 standard) |

### How the frontend uses it

```ts
const { data, error } = await api.GET("/users/{id}", { params: { path: { id } } })
if (error) {
  if (error.code === "USER_NOT_FOUND") return showNotFound()
  return toast(t(`errors.${error.code}`), { ref: error.traceId })
}
data.name // data is the user itself; no data.data
```

### Rejected: always-wrapped envelope

```json
{ "success": true, "data": { "id": "usr_123" }, "error": null }
```

It repeats what the HTTP status already says, every client must unwrap `data`, and generated types get noisier.

## Headers

### Request

| Header | When | Purpose |
|---|---|---|
| `Cookie` (web) / `Authorization: Bearer <token>` (mobile) | Authenticated calls | Session token. See [Authentication](../06-standards/auth.md). |
| `Content-Type: application/json` | Requests with a body | |
| `Accept-Language` | Always | Language for messages (`en`, `hi`) |
| `Idempotency-Key` | **Required** on side-effecting POSTs | Safe retries. See [Idempotency](#idempotency). |
| `X-Client-Platform` | Always, set by the client | `web`, `ios` or `android` |
| `X-Client-Version` | Always, set by the client | e.g. `1.4.2`. Lets the backend support old apps or force an update. |
| `traceparent` | Optional | Continues a trace started by the client |

### Response

| Header | When | Purpose |
|---|---|---|
| `X-Trace-Id` | Always | Same ID as in logs and errors |
| `Content-Type` | With a body | `application/json` or `application/problem+json` |
| `Cache-Control: no-store` | Authenticated responses | Private data is never cached |
| `Retry-After` | With `429` and `503` | Seconds to wait before retrying |
| `Idempotent-Replayed: true` | When a stored response is replayed | Tells the client this is a retry result |

## Idempotency

**Problem it solves:** the network drops after the server processed a request, so the client retries, and the user is charged twice or gets two orders.

The **frontend** generates the key, and the **key itself** is how the server knows two requests are the same. The server never guesses from the content.

### Rules

- **Required** on every POST that creates something or has a side effect (payment, order, sending a message). Missing → `400 IDEMPOTENCY_KEY_REQUIRED`.
- Not needed on GET, PUT and DELETE: they are idempotent by definition.
- The key is a **UUID v4**, one per **user action**.
- The **server** stores, per key: who sent it (scope), request fingerprint (hash of method + path + body), status, response, and creation time.
- Keys expire after **24 hours**.
- **Success and 4xx results are saved and replayed**: retrying would not change the answer. **5xx results are not saved**: the row is removed so a retry can actually run again.

### Who generates it, and when

- The **frontend** creates a new UUID when a **user action starts**: the user opens the "Pay" screen, or taps "Create order".
- It **keeps that key in memory** (component state) for as long as that action is not finished.
- **Every retry** of that action sends the **same stored key**. It never makes a new one.
- Once the action **succeeds**, or the user changes the form, the key is discarded. The next action gets a new one.

```ts
// one key per action, kept in state
const [key, setKey] = useState(() => crypto.randomUUID())

async function pay() {
  const res = await api.POST("/payments", {
    body: form,
    headers: { "Idempotency-Key": key }, // same key on every retry
  })
  if (res.data) setKey(crypto.randomUUID()) // success → next action gets a new key
}
```

The API client's automatic retries reuse the same headers, so the key carries through on its own.

**Payments (recommended):** also save the key in storage until success, so a retry after the app is killed and reopened still uses the same key.

### How the server knows it is the same request

**Same key = same action.** That is the whole rule.

```
Request arrives with key K
   │
   ├─ Insert row (scope, K, status=processing)   ← primary key (scope, K)
   │     ├─ insert OK → new action → do the work → save response, status=done
   │     └─ insert FAILS (K already exists):
   │           ├─ different body                → 422 IDEMPOTENCY_KEY_REUSED
   │           ├─ status=done                   → return saved response (no repeat)
   │           ├─ status=processing, < 60 s old → 409 REQUEST_IN_PROGRESS
   │           └─ status=processing, ≥ 60 s old → abandoned: take over, reset created_at, run
```

The database's **unique constraint** is what guarantees it. Even if two copies of a request arrive in the same millisecond, only one insert can succeed.

### Server behaviour

| Situation | Response |
|---|---|
| New key | Process normally; store the result |
| Same key, same body, finished | Return the **stored response** with `Idempotent-Replayed: true`; do nothing again |
| Same key, still processing (under 60 s) | `409 REQUEST_IN_PROGRESS` |
| Same key, processing for 60 s or more | Treated as **abandoned** (server crashed mid-request): the retry takes over and runs |
| Same key, **different** body | `422 IDEMPOTENCY_KEY_REUSED` |
| First attempt ended in a 5xx | Nothing was saved, so the retry runs normally |
| No key on a required endpoint | `400 IDEMPOTENCY_KEY_REQUIRED` |

### Example

```http
POST /payments
Idempotency-Key: 3f1c2a9e-7b4d-4f6a-9c1e-2d8b5a7e0f13
Content-Type: application/json

{ "orderId": "ord_77", "amount": { "amount": 49900, "currency": "INR" } }
```

The first call returns `201`. A retry with the same key returns the same `201` body plus `Idempotent-Replayed: true`, and no second charge is made.

### Real cases

| What happens | Result |
|---|---|
| User double-taps "Pay" | Both taps send the same key, so only one payment. The button is also disabled while sending. |
| Network times out, app retries | Same key, so the server returns the saved result. No double charge. |
| User pays, then pays again for a **new** order | New action, new key, new payment. Correct. |
| A malicious or buggy client sends a new key every time | No protection, because the key is the client's promise. That is why the button is disabled too, and why server-side business rules (e.g. "one payment per order") stay in place. |

### Storage

- Keys are stored in **Postgres**, in an `idempotency_keys` table **in each service's own schema**. No extra service.
- The key row is written in the **same transaction** as the work it protects, so a key is never saved without its result, or the other way round.
- The primary key `(scope, key)` blocks duplicates. `scope` is the user's internal ID, the calling service's name (gRPC), or `anonymous` for calls without a user. It also stops one user replaying another user's key to read their response.
- Keys older than **24 hours** are deleted by a cleanup job (see [Open topics](../07-roadmap/open-topics.md): scheduled jobs).
- Table definition: [Schema conventions → `idempotency_keys`](../04-database/schema-conventions.md#idempotency_keys).
- The idempotency logic is written **once per backend language**: REST middleware and gRPC interceptor in a shared library.

## Pagination

**Required on every list endpoint.** No endpoint returns an unbounded list.

### Cursor-based, not page numbers

| Page numbers (`?page=3`) | Cursor (`?cursor=…`) |
|---|---|
| Rows added or removed shift pages, so items are skipped or repeated | Stable: continues exactly after the last item seen |
| Slow on large tables (`OFFSET` scans every skipped row) | Fast at any depth (uses an index) |

### Rules

- Request: `GET /users?limit=50&cursor=eyJpZCI6...`
- `limit`: default **50**, maximum **100**. A larger value is capped at 100.
- Response: `{ "items": [...], "nextCursor": "..." }`. `nextCursor: null` means the last page.
- The cursor is **opaque** to clients: a base64 encoding of the last item's sort value and **public ID** (never the internal ID, since base64 can be decoded). Clients pass it back unchanged and never build or parse it.
- Ordering is always **stable**: the sort field plus `id` as a tiebreaker (e.g. `createdAt DESC, id DESC`).
- Filters and sort are query parameters (`?status=active&sort=-createdAt`) and must be identical across pages of the same list.
- An invalid or tampered cursor → `400 INVALID_CURSOR`.
- **No total count** by default (expensive on large tables). Add a separate count endpoint only where a screen truly needs it.

## Data conventions

| Item | Standard | Example |
|---|---|---|
| JSON field names | `camelCase` | `createdAt` |
| Timestamps | ISO 8601, UTC | `2026-12-18T06:29:00Z` |
| IDs | The resource's **public ID**, in a field named `id`. Internal IDs are never exposed. | `"usr_7Kp2mXq9LwR4nT8vB3cZ"` |
| Money | Integer in the smallest unit + currency | `{ "amount": 49900, "currency": "INR" }` |
| Error codes | Stable `UPPER_SNAKE_CASE` | `USER_NOT_FOUND` |
| Version | Integer, returned on GET, sent back on PUT/PATCH | `"version": 3` |

Examples in this document shorten public IDs (e.g. `usr_123`) for readability. Real ones have a fixed-length random part. See [Identifiers](../04-database/schema-conventions.md#identifiers).

## Concurrent edits (`version`)

Every editable resource includes `version`. Clients send back the version they loaded; if someone else saved first, the update is rejected:

```http
HTTP/1.1 409 Conflict
Content-Type: application/problem+json

{
  "type": "https://myapp.com/errors/version-conflict",
  "title": "Edited by someone else",
  "status": 409,
  "code": "VERSION_CONFLICT",
  "detail": "Reload and try again",
  "traceId": "a71c…"
}
```

The frontend reloads the resource and lets the user re-apply their change. See [Schema conventions](../04-database/schema-conventions.md#optimistic-locking-version).

## Status codes

| Code | Meaning |
|---|---|
| `200` | OK |
| `201` | Created |
| `204` | Success, no body |
| `400` | Bad request (malformed, missing idempotency key, invalid cursor) |
| `401` | Not signed in |
| `403` | Signed in, not allowed |
| `404` | Not found |
| `409` | Conflict (duplicate, request in progress, version conflict) |
| `422` | Validation failed |
| `429` | Rate limited |
| `500` | Server error |
| `503` | Temporarily unavailable |

## Rules

- The frontend acts on `code`, never on `message` or `detail`. Codes map to translated text.
- `500` responses never include stack traces, SQL or internal details.
- **CSRF** (web, cookie auth): `SameSite=Lax` cookies, and the backend checks the `Origin` header on POST, PUT, PATCH and DELETE.
- All of the above is declared in `contracts/openapi.yaml`: the shared `Problem` schema, the `Idempotency-Key` header, and the list shape.
