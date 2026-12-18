# Events and Messaging

> **Status:** Adopted

## Decision

| Concern | Standard |
|---|---|
| Broker | **Kafka** or **NATS JetStream**, chosen once at project start |
| Sending | **Transactional outbox**: the event is saved in the same transaction as the change; a relay in the service publishes it |
| Receiving | **Inbox**: every event is deduplicated, then handled in one transaction |
| Failures | **5 attempts**, then the event goes to the **`dead_letter_events` table** |
| Contract | **Protobuf**, in `contracts/proto/<domain>/v1/events.proto` |
| Delivery guarantee | At least once from the broker; **exactly once in effect** through the inbox |

No change-data-capture tool (e.g. Debezium) is used: each service publishes its own events through its outbox.

## Events or gRPC?

| Use | When | Example |
|---|---|---|
| **gRPC** | The caller needs an answer now, or must change another service's data | Billing asks identity for a user's name |
| **Event** | Something happened, and others may react in their own time | `InvoicePaid` → send a receipt, update a report |

The sender of an event never knows or waits for its consumers. Adding a consumer never changes the sender.

## Broker

Chosen once at project start, like the [database topology](../04-database/schema-conventions.md#database-topology-and-foreign-keys).

| | Kafka | NATS JetStream |
|---|---|---|
| Choose when | High volume, data pipelines, long retention, an existing Kafka cluster | Small to medium projects, a single EC2, simplicity |
| Runs as | A cluster, or managed (e.g. MSK) | One small container |

Services never call the broker client directly. They use one **publish/subscribe interface** in `backend/libs/<language>/`, with one adapter per broker. Outbox, inbox, retries and dead letters behave identically on both.

| Concept | Kafka | NATS JetStream |
|---|---|---|
| Channel per domain | Topic `invoices.v1` | Stream with subjects `invoices.v1.>` |
| Ordering key | Message key = `partition_key` | Subject `invoices.v1.<EventName>.<partition_key>` |
| One handler | Consumer group `<service>.<handler>` | Durable consumer `<service>.<handler>` |

## Flow

```
Request ─► BEGIN
           ├─ update invoice (version 4 → 5)
           └─ insert outbox_events row
           COMMIT ─► response to client
                │
   relay (inside the same service) ─► broker ─► mark row published
                                         │
                       consumer (billing.send-receipt)
                       ├─ BEGIN
                       ├─ insert inbox_events row (duplicate? → skip)
                       ├─ version check (old? → skip)
                       ├─ handle
                       └─ COMMIT ─► acknowledge to broker
```

The API handler **never publishes directly**. It only writes the outbox row; the relay publishes after commit.

## Contracts

Every event **body** is a Protobuf message: **one message per event type**. The envelope is not part of it (see [Envelope](#envelope)). Contracts use the same Buf setup as gRPC (see [Service-to-service](service-to-service.md#contracts)).

### Where

All events of a domain live in **one file**, `contracts/proto/<domain>/v1/events.proto`, next to that domain's gRPC file.

```
contracts/proto/
├── invoices/v1/
│   ├── invoices.proto     ← gRPC (if any)
│   └── events.proto       ← all invoice events
└── users/v1/
    └── events.proto       ← all user events
```

### Defining events

```protobuf
// contracts/proto/invoices/v1/events.proto
syntax = "proto3";
package invoices.v1;

message Money {                 // shared piece, reused below
  int64  amount   = 1;          // minor units (paise, cents)
  string currency = 2;          // "INR"
}

message InvoiceCreated {
  string invoice_id  = 1;       // public ID "inv_…"
  int32  version     = 2;
  string customer_id = 3;       // public ID "usr_…"
  Money  total       = 4;
}

message InvoicePaid {
  string invoice_id = 1;
  int32  version    = 2;
  Money  paid       = 3;
}

message InvoiceRefunded {
  string invoice_id = 1;
  int32  version    = 2;
  Money  refunded   = 3;
  string reason     = 4;
}
```

The numbers (`= 1`, `= 2`) are field IDs; they are never reused or renumbered. `bun run codegen` turns the file into typed code, e.g. `gen/go/invoices/v1/`.

### Validation (protovalidate)

Protobuf checks field **names and types**, not **values**: a missing field arrives as `""` or `0` without error. Value rules are declared in the `.proto` with **[protovalidate](https://github.com/bufbuild/protovalidate)** and enforced automatically by the shared code.

```protobuf
import "buf/validate/validate.proto";

message Money {
  int64  amount   = 1 [(buf.validate.field).int64.gt = 0];
  string currency = 2 [(buf.validate.field).string.len = 3];        // ISO 4217, e.g. "INR"
}

message InvoicePaid {
  string invoice_id = 1 [(buf.validate.field).string.prefix = "inv_"];
  int32  version    = 2 [(buf.validate.field).int32.gt = 0];
  Money  paid       = 3 [(buf.validate.field).required = true];
}
```

**Required for every event**

| Field | Rule |
|---|---|
| Entity public ID | Prefix of its table, from `contracts/prefixes.yaml` (e.g. `string.prefix = "inv_"`) |
| `version` | `gt = 0` |
| Nested messages the event cannot do without | `required = true` |

**Any other rule is the developer's choice.** Add whatever the domain needs, for example:

| Need | Rule |
|---|---|
| Length limits | `string.min_len`, `string.max_len` |
| Allowed values | `string.in = ["card", "upi"]`, `enum.defined_only = true` |
| Formats | `string.email`, `string.uri`, `string.uuid`, `string.pattern` (regex) |
| Number ranges | `gt`, `gte`, `lt`, `lte` |
| Lists | `repeated.min_items`, `repeated.max_items`, `repeated.unique` |
| Rules across fields | A CEL expression on the message: `option (buf.validate.message).cel = { id: "refund_within_total", message: "refund exceeds total", expression: "this.refunded.amount <= this.total.amount" };` |

**Where it is enforced**

| Side | When | On failure |
|---|---|---|
| Sender | `outbox.Add` | Returns an error; the transaction rolls back and the request fails. An invalid event is never stored |
| Consumer | Before the handler runs | **Permanent error**: no retries, straight to [dead letters](#retries-and-dead-letters) |

Service code never re-checks these rules by hand. The protovalidate dependency is declared once in `contracts/buf.yaml`.

### Sending

```go
// billing service, inside the same transaction as the change
outbox.Add(tx, &invoicesv1.InvoicePaid{
    InvoiceId: inv.PublicID,
    Version:   inv.Version,
    Paid:      &invoicesv1.Money{Amount: 5000, Currency: "INR"},
})
```

The shared code fills in the envelope headers (`event_id`, `event_type`, `source`, `occurred_at`, `traceparent`).

### Receiving

```go
// any consumer
events.Handle("billing.send-receipt", func(tx Tx, e *invoicesv1.InvoicePaid) error {
    return sendReceipt(e.InvoiceId, e.Paid.Amount)
})
```

The consumer receives a typed `InvoicePaid`: no parsing, no guessing of field names. The shared code reads `event_type` from the headers to decode the body into the right message.

### Adding an event

1. Add one message to the domain's `events.proto`, with its validation rules.
2. Run `bun run codegen`.
3. Publish it with `outbox.Add`; consumers register with `events.Handle`.

### Contract rules

- An event is a **fact in the past tense**: `InvoicePaid`, never `PayInvoice`.
- `event_type` is the fully qualified message name: `invoices.v1.InvoicePaid`.
- Every event carries the entity's **public ID** and **`version`**. Internal IDs never appear.
- `buf breaking` runs in CI. A breaking change means a new `v2` package and channel, never an edit that breaks `v1`.
- Carry what consumers need to act, not the whole entity. Consumers needing more call the owner over gRPC.

## Envelope

Every message carries the same headers; the Protobuf message is the body.

| Header | Example | Purpose |
|---|---|---|
| `event_id` | `0193f2c4-…` (UUID v7) | Global identity; consumers deduplicate on it |
| `event_type` | `invoices.v1.InvoicePaid` | Which Protobuf message the body is |
| `source` | `billing` | Service that published it |
| `occurred_at` | `2026-12-18T09:30:00Z` | When it happened |
| `traceparent` | `00-4bf92f…-…-01` | Continues the trace into consumers |

## Outbox (sender)

### `outbox_events`

| Column | Type | Null | Purpose |
|---|---|---|---|
| `seq` | `bigint` identity | No | Primary key. Send order, assigned by Postgres at insert |
| `event_id` | `uuid` | No | Event identity (UUID v7), unique |
| `event_type` | `text` | No | e.g. `invoices.v1.InvoicePaid`; selects the channel |
| `partition_key` | `text` | No | Entity public ID; keeps one entity's events in order |
| `payload` | `bytea` | No | Encoded Protobuf message |
| `traceparent` | `text` | Yes | Trace context to continue |
| `occurred_at` | `timestamptz` | No | The transaction's `now()` |
| `published_at` | `timestamptz` | Yes | `NULL` until published |
| `attempts` | `int` | No | `DEFAULT 0`. Failed publish attempts |
| `last_error` | `text` | Yes | Reason for the last failure |

| Constraint / index | Definition |
|---|---|
| `pk_outbox_events` | Primary key `(seq)` |
| `uq_outbox_events_event_id` | Unique `(event_id)` |
| `idx_outbox_events_pending` | Index on `(seq) WHERE published_at IS NULL` |
| `idx_outbox_events_published_at` | Index on `(published_at)`, for cleanup |

### Why `seq` and not the UUID for order

Two requests changing the same invoice are serialized by the row lock. A UUID v7 created in the app **before** the lock can carry an earlier time than the request that actually committed first, so ordering by it could publish `InvoiceRefunded` before `InvoicePaid`. `seq` is assigned **when the outbox row is inserted**, after the lock is held, so for one entity it always follows the real order. `event_id` remains the global identity: `seq` values from different services would clash.

### Outbox rules

- The outbox row is inserted **in the same transaction** as the business change. Both are saved, or neither.
- `occurred_at` is the transaction's `now()`, so it matches the entity's `updated_at`.
- **One active relay per service**, held by a Postgres advisory lock, publishing in `seq` order.
- A broker outage is temporary: the relay **retries indefinitely** with backoff. Events wait safely in the table.
- Payload size is checked **before** insert (limit **1 MB**), so an oversized event fails the request instead of blocking the relay.
- Published rows are deleted after **7 days**.

## Inbox (receiver)

### `inbox_events`

| Column | Type | Null | Purpose |
|---|---|---|---|
| `consumer` | `text` | No | Handler name, `<service>.<handler>`, e.g. `billing.send-receipt` |
| `event_id` | `uuid` | No | From the envelope |
| `event_type` | `text` | No | For debugging |
| `processed_at` | `timestamptz` | No | `DEFAULT now()` |

| Constraint / index | Definition |
|---|---|
| `pk_inbox_events` | Primary key `(consumer, event_id)` |
| `idx_inbox_events_processed_at` | Index on `(processed_at)`, for cleanup |

### Handling an event

```
1. BEGIN
2. INSERT INTO inbox_events … ON CONFLICT DO NOTHING
3. Nothing inserted?          → duplicate → COMMIT, acknowledge, stop
4. event.version ≤ applied?   → stale     → COMMIT, acknowledge, stop
5. Run the handler (its database changes)
6. COMMIT → acknowledge to the broker
```

| Crash point | Result |
|---|---|
| Before step 6 | Everything rolls back; the broker redelivers; it runs once cleanly |
| After step 6, before acknowledging | The broker redelivers; step 3 skips it |

### Inbox rules

- Each handler is its own consumer (`<service>.<handler>`), so handlers succeed, fail and deduplicate independently.
- **Version check:** a consumer never applies an event older than what it has already applied. This makes late, replayed or reordered events harmless.
- **Side effects outside the database** (payments, emails) pass `event_id` as the **idempotency key** to the external API. Where the provider has none, a rare duplicate is accepted.
- No status column: a failed handler rolls back, so no row exists and the event is retried.
- Rows are deleted after **30 days**, longer than any redelivery window.

## Retries and dead letters

### Retries

| Failure | Action |
|---|---|
| **Temporary** (database busy, network error, dependency down) | Retry the same event: 1 s → 5 s → 30 s → 2 min → 10 min (**5 attempts**) |
| **Permanent** (fails validation, unknown event type or version) | No retry: straight to dead letters |
| Still failing after 5 attempts | Dead letters |

While an event is retried, later events on the same channel and key wait. This is deliberate: it preserves order.

Attempts are counted by the shared consumer code, not by the broker (Kafka does not count redeliveries per message).

### `dead_letter_events`

Dead events are stored in **Postgres**, not in broker dead-letter topics: they can be searched with SQL, never expire, and are revived the same way on Kafka and NATS.

| Column | Type | Null | Purpose |
|---|---|---|---|
| `consumer` | `text` | No | Handler that failed |
| `event_id` | `uuid` | No | The event |
| `event_type` | `text` | No | e.g. `invoices.v1.InvoicePaid` |
| `partition_key` | `text` | No | Affected entity's public ID |
| `headers` | `jsonb` | No | Original envelope, for an exact replay |
| `payload` | `bytea` | No | Original Protobuf body |
| `error` | `text` | No | Last error |
| `attempts` | `int` | No | Attempts made |
| `status` | `text` | No | `dead`, `replayed` or `discarded` |
| `failed_at` | `timestamptz` | No | `DEFAULT now()` |
| `resolved_at` | `timestamptz` | Yes | When replayed or discarded |
| `resolved_by` | `text` | Yes | Who replayed or discarded it |

| Constraint / index | Definition |
|---|---|
| `pk_dead_letter_events` | Primary key `(consumer, event_id)` |
| `chk_dead_letter_events_status` | `status IN ('dead', 'replayed', 'discarded')` |
| `idx_dead_letter_events_dead` | Index on `(failed_at) WHERE status = 'dead'` |

### Dead-letter rules

- Writing the dead letter and acknowledging the event let the consumer **move on**; later events keep flowing.
- **Any `dead` row raises an alert.**
- After the bug is fixed, the event is replayed **from the table**, through the normal inbox and version check:

```
bun run events:replay  <consumer> <event_id>     # one event
bun run events:replay  <consumer> --type <event_type>   # all dead events of a type
bun run events:discard <consumer> <event_id>     # never run it; kept for the record
```

- Replay runs only that consumer's handler. It **never re-publishes** to the broker, so other consumers do not receive the event twice.
- If a newer version of the entity was applied meanwhile, the version check skips the replayed event. That is correct, but it should be reviewed.
- `dead` rows are never deleted automatically. Resolved rows are deleted after **30 days**.

## Ordering

Order is guaranteed **per entity** (`partition_key`), not across entities:

1. The outbox publishes in `seq` order.
2. The broker keeps order per key (Kafka partition key, NATS subject).
3. A failing event blocks its key until retried or dead-lettered.
4. The **version check** is the final safety net against anything arriving late or twice.

Consumers must not assume order across different entities or channels.

## Shared tables

`outbox_events`, `inbox_events` and `dead_letter_events` are [shared system tables](../04-database/schema-conventions.md#shared-system-tables):

- Defined **once** in `db/shared/`, generated into each service's schema by `db:diff`, checked for drift in CI.
- The shared definition may be changed (one PR, applied to every service). **No service defines its own** outbox, inbox or dead-letter table.
- Only the shared code in `backend/libs/<language>/` reads or writes them.
- No standard audit columns: the business rows carry the audit trail.

## Written once, in `backend/libs/<language>/`

| Component | Does |
|---|---|
| Outbox writer | Inserts the outbox row inside the caller's transaction; checks payload size |
| Relay | Advisory lock, publishes in `seq` order, retries, marks published |
| Consumer runner | Inbox insert, version check, retries with backoff, dead-lettering, acknowledgement |
| Broker adapters | Kafka and NATS JetStream behind one interface |
| Replay commands | `events:replay`, `events:discard` |

Service code only writes `outbox.Add(tx, event)` and handler functions.

## Observability

- `traceparent` travels in every event; consumer logs and spans continue the producer's trace.
- Metrics: outbox pending count and **age of the oldest pending event**, consumer lag, retries, dead-letter count.
- Alerts: oldest pending outbox event older than **5 minutes**; any `dead` row.

## Values

| Setting | Value |
|---|---|
| Consumer attempts | 5 (1 s, 5 s, 30 s, 2 min, 10 min) |
| Maximum payload | 1 MB |
| Outbox retention (published) | 7 days |
| Inbox retention | 30 days |
| Resolved dead letters retention | 30 days |
| Outbox lag alert | 5 minutes |

Cleanup jobs are defined with scheduled jobs ([Open topics](../07-roadmap/open-topics.md)).
