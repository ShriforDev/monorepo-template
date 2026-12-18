# Observability

> **Status:** Adopted

## Decision

Observability has two levels:

| Level | What | Cost |
|---|---|---|
| **Baseline**, always on | JSON logs to stdout with Docker log rotation · trace ID on every request · `/health` endpoint | Free; no external service |
| **Full stack**, optional per project | OpenTelemetry → self-hosted Grafana stack (metrics, logs, traces, dashboards, alerts) | No vendor fees; about 2 GB RAM when on |

The full stack is controlled by one switch and is **off by default**:

```
OBSERVABILITY_ENABLED=false
```

App code is identical in every project. Only the switch, and whether the stack is started, changes.

**Not used:** Sentry, CloudWatch Logs, paid observability SaaS.

## Baseline (always on)

### Logs

- The backend writes **structured JSON logs to stdout**. It never writes log files itself.
- Docker captures stdout and stores it on the host with **rotation**: 10 MB per file, at most 3 files, so at most **30 MB per container**. The disk can never fill up from logs.

`infra/deploy/compose.prod.yaml`:

```yaml
services:
  backend:
    logging:
      driver: local        # compressed, rotated
      options:
        max-size: "10m"
        max-file: "3"
```

Or once for every container on the server, in `/etc/docker/daemon.json`:

```json
{ "log-driver": "local", "log-opts": { "max-size": "10m", "max-file": "3" } }
```

Reading logs:

```sh
docker logs backend --since 1h
docker logs backend | grep <trace-id>
```

**Limits:** only the most recent logs are kept (typically a few days, depending on traffic), and they are deleted when the container is recreated on deploy. For longer history, turn on the full stack.

### Log fields

| Field | Always | Example |
|---|---|---|
| `time` | Yes | `2026-12-18T06:23:17Z` |
| `level` | Yes | `info` |
| `msg` | Yes | `order created` |
| `trace_id` | Yes, inside a request | `4bf92f3577b34da6a3ce929d0e0e4736` |
| `user_id`, `tenant_id` | When known | |

| Level | Use for |
|---|---|
| `error` | Needs action |
| `warn` | Unexpected but handled |
| `info` | Key events |
| `debug` | Development only; **off in prod** |

### Health endpoint

`GET /health` returns OK when the app is running and the database is reachable.

## Trace ID

### What it is

One unique ID per request, in the **W3C `traceparent` format** used by OpenTelemetry. It is the single ID for a request; no separate request ID is used.

### Scope

- **One trace ID = one request.** It is carried through everything that request touches: handler, database queries, calls to other services.
- A multi-step **user flow** (sign up → verify OTP → create profile) is several requests, so it has several trace IDs. Use `user_id` to see everything one user did.
- A **background job or event** started by a request gets its own trace ID and stores the original as `parent_trace_id`.

### Flow

1. A request arrives. If it carries a `traceparent` header, the backend uses that ID; otherwise it creates one.
2. The ID is stored in the request context, so every log line for the request includes `trace_id`.
3. Outgoing calls (database, other services) carry the ID onward.
4. Every response includes the header `X-Trace-Id`.
5. Error responses also include it in the body, as `traceId` in the standard error shape (see [API conventions](../02-api/api-conventions.md)):

   ```json
   { "status": 402, "code": "PAYMENT_FAILED", "title": "Card declined", "traceId": "4bf92f…" }
   ```

6. Web and mobile show it on error screens ("Something went wrong · ref 4bf92f"), so users can report it.

### Off vs on

| Observability | Finding a request |
|---|---|
| Off | `docker logs backend \| grep 4bf92f` |
| On | The same ID opens the full trace in Grafana: a timeline of where the time went (API 20 ms → DB 340 ms → email 50 ms) |

## Full stack (optional)

Enabled with `OBSERVABILITY_ENABLED=true` and by starting the stack.

```
backend ──OpenTelemetry──▶ OTel Collector ─┬─▶ Prometheus  (metrics)
                                           ├─▶ Loki        (logs)
                                           └─▶ Tempo       (traces)
                                                   │
                                                Grafana  (dashboards + alerts)
```

| Component | Role |
|---|---|
| **OpenTelemetry (OTel)** | Vendor-neutral standard and SDKs (Go, Python, Java, TS) for traces, metrics and logs |
| **OTel Collector** | Receives everything from the backend and forwards it |
| **Prometheus** | Stores metrics |
| **Loki** | Stores logs, kept across deploys |
| **Tempo** | Stores traces |
| **Grafana** | Dashboards and alerts (email or Telegram) |

Location: `infra/observability/`, as a Docker Compose **profile**, started with one command or skipped entirely.

**Metrics per endpoint (RED):** request **R**ate, **E**rror percentage, **D**uration.

**Alerts, only for things that need action:**
- API down
- Spike in error rate or `error` logs
- Database disk above 80%
- Failed backup

**Hosting:** about 2 GB RAM. Use a slightly larger EC2, or a separate small one.

**Portability:** because OpenTelemetry is vendor-neutral, the export target can later change (e.g. to Grafana Cloud) without code changes.

## Rules

- Trace IDs are generated or accepted in **one middleware**, written once per backend.
- The OpenTelemetry SDK is always initialised, **with no exporter when the switch is off**, so trace IDs are still real. A fully no-op setup produces empty IDs.
- **Never log** passwords, tokens, OTPs, full card numbers or personal data. Mask them.
- Never put personal data in trace IDs or trace attributes.
- `debug` logs are off in prod.
