# Infrastructure and Hosting

> **Status:** Adopted · Cloud: AWS

## Decision

| Part | Where it runs | How it ships |
|---|---|---|
| Local dev | Docker Compose (`infra/local`) | `bun run infra:up` |
| Web | **S3 + CloudFront** | CI builds and uploads static files |
| Backend | **Docker on EC2** | CI builds an image → **ECR** → EC2 pulls and runs it |
| Gateway | Only with 2+ services; Docker on EC2 | Own code or ready-made (Traefik, Envoy, Kong): developer's choice |
| Mobile | App Store and Play Store | **EAS Build**, **EAS Submit**, **EAS Update** |
| Database | Self-hosted Postgres on EC2, or RDS if extensions allow | See [Database](../04-database/database-and-migrations.md) |
| Cloud resources | Defined in **Terraform** | `terraform apply` |

## Web: S3 + CloudFront

A React/Vite build is only static files (HTML, JS, CSS). The browser runs them, so no server needs to be "started".

- **S3** holds the original copy, in one region.
- **CloudFront** (AWS's CDN) caches copies at edge locations worldwide and serves users from the nearest one.
- One bucket, one upload. Users everywhere get it fast, with HTTPS and your domain, and the bucket stays private.

**Benefits:** faster than one EC2 in one region; nothing to patch or restart; no always-on server cost. CloudFront's always-free tier (about 1 TB and 10 million requests a month at the time of writing) covers most apps. Check current AWS pricing before relying on it.

**Required settings**

- Return `index.html` for unknown paths, so routes like `/users/123` survive a page refresh.
- The API URL is baked in at build time (`VITE_API_URL`), so CI builds once per environment.

## Backend: Docker image, not `git pull`

| Old way | Standard |
|---|---|
| SSH into EC2, `git pull`, build on the server, restart | CI builds a Docker image, pushes it to ECR; EC2 pulls and runs it |
| Slow, depends on the server's setup, hard to roll back | Same image everywhere; rollback = run the previous image |

## Gateway: one front door for several services

With **one service**, it is the public entry point. No gateway is needed.
With **two or more services**, a **gateway** is always present. It is the only public entry point; every service stays private.

```
Web / Mobile ─► api.myapp.com ─► gateway ─┬─► identity   (/users/…)
                                          ├─► billing    (/invoices/…)
                                          └─► orders     (/orders/…)
```

Clients always call one address and never know how many services exist.

### What the gateway must do

| Duty | Detail |
|---|---|
| Route | Forward each path prefix to the service that owns it |
| HTTPS | Terminate TLS (e.g. Let's Encrypt, auto-renewing) |
| Check the session once | Validate the session with identity, then pass the verified user to services; services never handle cookies or tokens |
| Trace ID | Start or continue `traceparent` on every request |
| Errors | Its own errors (unauthenticated, unknown route, service down) use the [RFC 9457 format](../02-api/api-conventions.md) |
| Edge limits | CORS, request size limits, rate limiting where needed |
| Health | Expose `/health` |

### Which gateway: the developer's choice

Any option is allowed, as long as it does the duties above.

| Option | What it is | Fits when |
|---|---|---|
| **Own code** | A small service in the project's backend language, using its built-in reverse proxy | Full control; same language, libs and tooling as every other service |
| **Traefik** | Ready-made proxy, configured with YAML or Docker labels; built-in Let's Encrypt; session check via "forward auth" | No gateway code to write; Docker-based deploys |
| **Envoy** | High-performance proxy, strong HTTP and gRPC support | Large scale or advanced traffic control; config is verbose |
| **Kong** | API management on Nginx, with many plugins (auth, rate limits, logging) | Need for ready plugins; heavier, some features paid |

**Where it lives**

- Own code: `backend/services/gateway/`, like any other service (Dockerfile, CI, image).
- Ready-made: its config in `infra/gateway/`, run as a container from `infra/deploy/compose.prod.yaml`.

### No load balancer by default

The gateway runs on EC2 and handles HTTPS itself, so no AWS load balancer (ALB) is needed. Add an ALB in front only when you need **two or more gateway instances** or **zero-downtime gateway deploys**. Clients and services do not change when you do.

## Mobile: EAS

- **EAS Build** builds iOS and Android binaries in the cloud. No Mac needed for iOS.
- **EAS Submit** sends them to the stores.
- **EAS Update** pushes JavaScript-only fixes straight to installed apps, without store review.

## Terraform

Terraform describes AWS resources as code instead of console clicks:

```hcl
resource "aws_s3_bucket" "web" { bucket = "myapp-web" }
resource "aws_cloudfront_distribution" "web" { ... }
```

`terraform apply` creates or updates them.

**Benefits:** staging and prod are recreated identically; changes are reviewed in PRs; no undocumented manual clicks.

## Folder layout

```
infra/
├── local/                  # docker compose: Postgres, Redis, …
├── terraform/
│   ├── modules/            # written once, reused per environment
│   │   ├── web/            #   S3 + CloudFront + HTTPS certificate
│   │   ├── backend/        #   EC2 (or ECS) + security group + ECR repository
│   │   └── database/       #   Postgres (EC2 or RDS)
│   ├── envs/
│   │   ├── staging/        # same modules, small sizes
│   │   └── prod/           # same modules, larger sizes
│   └── bootstrap/          # one-time: S3 bucket for Terraform state
├── gateway/                # only with 2+ services and a ready-made gateway: its config
├── observability/          # optional: OTel Collector, Prometheus, Loki, Tempo, Grafana
└── deploy/
    └── compose.prod.yaml   # how EC2 runs the backend image, env loaded from secrets
```

- **Terraform creates the resources.** It runs rarely, when infrastructure changes.
- **Pipelines ship the code** onto those resources on every merge. See [CI/CD pipelines](ci-cd-pipelines.md).

## Growth path

Start simple: EC2 + Docker. Move to ECS or Cloud Run when scaling demands it. Adopt Kubernetes only when nothing simpler fits.
