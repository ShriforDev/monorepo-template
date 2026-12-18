# API Contract

> **Status:** Adopted

## Decision

`contracts/openapi.yaml` is the **single source of truth** for the public API.
Client and server code are generated from it; neither side is written by hand against the other.

There is **one public API contract** per project. With several services, each service implements the operations of its own domain (grouped by OpenAPI tag, ownership in `CODEOWNERS`), and the [gateway](../05-infrastructure/infrastructure.md#gateway-one-front-door-for-several-services) routes each path prefix to the owning service. Clients always call one address.

## What the contract is

One YAML file that describes every endpoint: its URL, what it accepts and what it returns. Both sides agree on it.

```yaml
paths:
  /users/{id}:
    get:
      operationId: getUser
      parameters:
        - name: id
          in: path
          required: true
          schema: { type: string }
      responses:
        "200":
          content:
            application/json:
              schema:
                type: object
                properties:
                  id:   { type: string }
                  name: { type: string }
```

## What is generated from it

| Side | Output | Example tool |
|---|---|---|
| Client | Typed TypeScript functions in `packages/api-client`, used by web and mobile | `openapi-typescript` + `openapi-fetch` |
| Server | **Server stubs**: an interface per endpoint, plus routing, parsing and types. The backend fills in the logic. | `oapi-codegen` (Go); generators exist for most languages |

Client usage:

```ts
const { data } = await api.GET("/users/{id}", { params: { path: { id: "123" } } })
data.name // typed; a typo is a compile error
```

Server stub (Go):

```go
type ServerInterface interface {
    GetUser(w http.ResponseWriter, r *http.Request, id string)
}
```

Response shape, errors, headers, idempotency and pagination follow [API conventions](api-conventions.md).

## Workflow

1. Change `contracts/openapi.yaml` first.
2. Run `bun run codegen` to regenerate client and server code.
3. Fix every compile error on both sides.
4. CI regenerates the code and fails if it differs from what was committed (codegen drift check).

## Benefits

- **Any backend language.** Clients depend on the contract, never on the backend's code.
- **No silent mismatches.** A renamed field breaks the build, not production.
- **Less hand-written code.** No manual `fetch` calls, response types or routing.
- **One place to read** the whole API, for people and AI agents alike.
- **Parallel work.** Once the contract is agreed, frontend and backend proceed together.
- **Free documentation.** Swagger UI renders the file as interactive API docs.

## Limits

The contract catches changes to the **shape** of the API. It does not catch:

- **Changes in meaning with the same shape**, e.g. `price` stops including tax. Tests cover this.
- **Old mobile apps** still installed on phones, running old code until users update.

## Compatibility rules

- Never remove or rename a field that clients use. **Add** new fields instead.
- Remove a field only after no supported app version uses it.
- For breaking changes that cannot be avoided, version the API (`/v2`).
