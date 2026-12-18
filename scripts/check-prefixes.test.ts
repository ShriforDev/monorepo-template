import { describe, expect, test } from "bun:test";
import { check, type Migration } from "./check-prefixes";

const registry = (body: string) => `# comment\nactive:\n${body}\nretired:\n  crt: billing.carts\n`;
const mig = (service: string, file: string, sql: string): Migration => ({ service, file: `${service}/${file}`, sql });

describe("check-prefixes", () => {
  test("the empty template registry passes", () => {
    expect(check("active: {}\n\nretired: {}\n", [])).toEqual([]);
  });

  test("a valid registry covering its tables passes", () => {
    const migrations = [
      mig("identity", "001.sql", 'CREATE TABLE "identity"."users" ("id" uuid NOT NULL, "public_id" text NOT NULL, PRIMARY KEY ("id"));'),
      mig("billing", "001.sql", "CREATE TABLE invoices (\n  id uuid,\n  public_id text\n);"),
      mig("billing", "002.sql", "CREATE TABLE invoice_lines (invoice_id uuid, line int);"), // no public_id: link/system table
    ];
    expect(check(registry("  usr: identity.users\n  inv: billing.invoices"), migrations)).toEqual([]);
  });

  test("rejects malformed and reused prefixes", () => {
    const errors = check(registry("  USR: identity.users\n  crt: billing.other\n  ab: notatable"), []);
    expect(errors.some((e) => e.includes('"USR" must be 2-4 lowercase letters'))).toBe(true);
    expect(errors.some((e) => e.includes('"crt" already used'))).toBe(true);
    expect(errors.some((e) => e.includes('"notatable" must be <schema>.<table>'))).toBe(true);
  });

  test("rejects a table with two active prefixes", () => {
    expect(check(registry("  usr: identity.users\n  use: identity.users"), [])).toContainEqual(
      expect.stringContaining('already has prefix "usr"'),
    );
  });

  test("reports a public_id table without a prefix, unless it was dropped", () => {
    const created = mig("orders", "001.sql", "CREATE TABLE orders.orders (id uuid, public_id text);");
    expect(check(registry(""), [created])).toEqual([
      "orders.orders has a public_id column but no active prefix in prefixes.yaml",
    ]);
    const dropped = mig("orders", "002.sql", "DROP TABLE IF EXISTS orders.orders;");
    expect(check(registry(""), [created, dropped])).toEqual([]);
  });

  test("rejects unrecognised lines instead of ignoring them", () => {
    expect(check("active:\n    usr: identity.users\n", [])[0]).toContain("unrecognised line");
  });
});
