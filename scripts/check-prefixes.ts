// Validates contracts/prefixes.yaml and its coverage of the database migrations.
// Spec: docs/baseline/04-database/schema-conventions.md#prefix-registry
//
//   bun run check:prefixes
//
// Fails when: a prefix is malformed or listed twice, a table has two active prefixes,
// or a table with a public_id column in db/<service>/migrations has no active prefix.

import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

export type Migration = { service: string; file: string; sql: string };

const PREFIX = /^[a-z]{2,4}$/;
const TABLE = /^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/;
const SECTION = /^(active|retired):\s*(\{\})?\s*(#.*)?$/;
const ENTRY = /^ {2}([^\s:#]+):\s*([^\s#]+)\s*(#.*)?$/;

export function check(registry: string, migrations: Migration[]): string[] {
  const errors: string[] = [];
  const seenPrefix = new Map<string, number>();
  const activeTable = new Map<string, string>(); // table -> prefix
  let section: "active" | "retired" | null = null;

  registry.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1;
    if (raw.trim() === "" || raw.trimStart().startsWith("#")) return;

    const s = raw.match(SECTION);
    if (s) {
      section = s[1] as "active" | "retired";
      return;
    }

    const e = raw.match(ENTRY);
    if (!e || !section) {
      errors.push(`prefixes.yaml:${line}: unrecognised line "${raw.trim()}"`);
      return;
    }

    const [, prefix, table] = e;
    if (!PREFIX.test(prefix)) errors.push(`prefixes.yaml:${line}: prefix "${prefix}" must be 2-4 lowercase letters`);
    if (!TABLE.test(table)) errors.push(`prefixes.yaml:${line}: "${table}" must be <schema>.<table>`);

    const first = seenPrefix.get(prefix);
    if (first) errors.push(`prefixes.yaml:${line}: prefix "${prefix}" already used on line ${first}; prefixes are never reused`);
    else seenPrefix.set(prefix, line);

    if (section === "active") {
      const other = activeTable.get(table);
      if (other) errors.push(`prefixes.yaml:${line}: table "${table}" already has prefix "${other}"`);
      else activeTable.set(table, prefix);
    }
  });

  // Coverage: every live table with a public_id column needs an active prefix.
  const live = new Set<string>();
  const name = (q: string | undefined, fallback: string) => (q ?? fallback).replaceAll('"', "").toLowerCase();
  const statement = /\b(CREATE|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?(?:("?\w+"?)\.)?("?\w+"?)([\s\S]*?);/gi;

  for (const m of [...migrations].sort((a, b) => a.file.localeCompare(b.file))) {
    for (const [, verb, schema, table, body] of m.sql.matchAll(statement)) {
      const full = `${name(schema, m.service)}.${name(table, "")}`;
      if (verb.toUpperCase() === "DROP") live.delete(full);
      else if (/\bpublic_id\b/i.test(body)) live.add(full);
    }
  }
  for (const table of live) {
    if (!activeTable.has(table)) errors.push(`${table} has a public_id column but no active prefix in prefixes.yaml`);
  }

  return errors;
}

export function readMigrations(dbDir: string): Migration[] {
  if (!existsSync(dbDir)) return [];
  const out: Migration[] = [];
  for (const service of readdirSync(dbDir)) {
    const dir = join(dbDir, service, "migrations");
    if (service === "shared" || !existsSync(dir)) continue;
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql"))) {
      out.push({ service, file: `${service}/${file}`, sql: readFileSync(join(dir, file), "utf8") });
    }
  }
  return out;
}

if (import.meta.main) {
  const errors = check(readFileSync("contracts/prefixes.yaml", "utf8"), readMigrations("db"));
  for (const e of errors) console.error(`✗ ${e}`);
  if (errors.length > 0) process.exit(1);
  console.log("✓ prefix registry OK");
}
