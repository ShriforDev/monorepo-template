// Typed client for the public API, generated from contracts/openapi.yaml.
// Spec: docs/baseline/02-api/api-contract.md, docs/baseline/02-api/api-conventions.md
//
// Never edit src/schema.ts by hand: change the contract, then run `bun run codegen`.

import createClient from "openapi-fetch";
import type { components, paths } from "./schema";

export type { components, paths };

/** RFC 9457 error body: the only error shape the API returns. */
export type Problem = components["schemas"]["Problem"];

export type ClientPlatform = "web" | "ios" | "android";

export type ApiClientOptions = {
  baseUrl: string;
  platform: ClientPlatform;
  /** App version, e.g. "1.4.2"; lets the backend support or retire old clients. */
  version: string;
  /** Mobile only: returns the session token from secure storage. Web uses the httpOnly cookie. */
  getToken?: () => string | null | Promise<string | null>;
};

export function createApiClient({ baseUrl, platform, version, getToken }: ApiClientOptions) {
  const client = createClient<paths>({ baseUrl, credentials: "include" });

  client.use({
    async onRequest({ request }) {
      request.headers.set("X-Client-Platform", platform);
      request.headers.set("X-Client-Version", version);
      const token = await getToken?.();
      if (token) request.headers.set("Authorization", `Bearer ${token}`);
      return request;
    },
  });

  return client;
}

export type ApiClient = ReturnType<typeof createApiClient>;

/** True when an error body follows the RFC 9457 Problem shape. */
export function isProblem(value: unknown): value is Problem {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.status === "number" && typeof v.code === "string" && typeof v.traceId === "string";
}
