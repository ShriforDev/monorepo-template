import { describe, expect, test } from "bun:test";
import { createApiClient, isProblem } from "./index";

describe("isProblem", () => {
  test("accepts an RFC 9457 body", () => {
    expect(isProblem({ type: "about:blank", title: "Not found", status: 404, code: "USER_NOT_FOUND", traceId: "4bf9" })).toBe(true);
  });
  test("rejects anything else", () => {
    for (const v of [null, "error", { status: 404 }, { status: "404", code: "X", traceId: "t" }]) {
      expect(isProblem(v)).toBe(false);
    }
  });
});

describe("createApiClient", () => {
  test("sends the client headers and the bearer token", async () => {
    let seen: Headers | undefined;
    const original = globalThis.fetch;
    globalThis.fetch = (async (input: Request) => {
      seen = input.headers;
      return new Response(JSON.stringify({ status: "ok" }), { headers: { "Content-Type": "application/json" } });
    }) as typeof fetch;
    try {
      const api = createApiClient({ baseUrl: "http://api.test", platform: "ios", version: "1.2.3", getToken: () => "tok" });
      const { data } = await api.GET("/health");
      expect(data).toEqual({ status: "ok" });
      expect(seen?.get("X-Client-Platform")).toBe("ios");
      expect(seen?.get("X-Client-Version")).toBe("1.2.3");
      expect(seen?.get("Authorization")).toBe("Bearer tok");
    } finally {
      globalThis.fetch = original;
    }
  });
});
