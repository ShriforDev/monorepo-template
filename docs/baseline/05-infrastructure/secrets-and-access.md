# Secrets and Cloud Access

> **Status:** Adopted

## Decision

| Concern | Standard |
|---|---|
| CI access to AWS | **GitHub OIDC**: no stored AWS keys |
| Application secrets | **AWS SSM Parameter Store** (standard tier) |

## GitHub OIDC

**OIDC = OpenID Connect**, an open standard for one system to prove its identity to another (the same idea as "Sign in with Google").

| Old way | OIDC way |
|---|---|
| Create an AWS access key and paste it into GitHub secrets | Tell AWS once to trust this specific repository |
| The key never expires; if it leaks, AWS is exposed until someone notices | Each run, GitHub presents a signed token ("I am repo X, branch main"); AWS returns a temporary key that expires in about an hour |

Result: no long-lived key exists, so there is nothing to leak.

## Where secrets live

Database passwords, API keys and similar values are stored encrypted in AWS. The backend or the pipeline reads them at runtime, and only allowed IAM roles can read them. Git history never contains a secret.

| Service | What it is | When to use |
|---|---|---|
| **SSM Parameter Store** | SSM = AWS **Systems Manager** (from its old name, "Simple Systems Manager"). A simple encrypted key-value store: `/myapp/prod/DB_PASSWORD`. | **Default.** Free standard tier, enough for most apps. |
| **Secrets Manager** | A separate, paid service built only for secrets: automatic rotation, versioning, cross-account sharing. | Only with an AWS-managed database (RDS, Aurora) where rotation works out of the box. |

**Self-hosted database:** Secrets Manager can store the password, but rotation needs a custom Lambda function. Use Parameter Store and rotate by hand: change it in the database, update the parameter, restart the backend.

**Use one store per app.** Do not split secrets across both.

## Cost

Approximate, at the time of writing. Check current AWS and GitHub pricing.

| Item | Cost |
|---|---|
| OIDC | Free |
| SSM Parameter Store (standard) | Free |
| Secrets Manager | About $0.40 per secret per month, plus API calls |
| GitHub Actions | Free for public repositories; private repositories get a monthly free allowance (about 2,000 minutes on the free plan) |

## Portability (e.g. moving to GCP)

| AWS | GCP equivalent |
|---|---|
| OIDC trust in IAM | Workload Identity Federation (same OIDC standard) |
| SSM / Secrets Manager | Secret Manager |
| Terraform AWS modules | Rewritten for GCP resources; Terraform itself stays |

**Rule that keeps the app portable:** the application reads secrets only from **environment variables**, never from a cloud SDK directly. Cloud-specific parts stay in `infra/` and the pipelines.
