import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import pg from "pg";
import { migrate } from "../src/db.js";

const url = process.env.DATABASE_URL!;
const q = async (sql: string) => {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try { return (await c.query(sql)).rows; } finally { await c.end(); }
};

describe("migrations", () => {
  it("are applied once each; running again changes nothing", async () => {
    const files = readdirSync(new URL("../migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort();
    await migrate(url);
    await migrate(url);
    const rows = await q("select name from schema_migrations order by name");
    expect(rows.map((r) => r.name)).toEqual(files);
  });

  it("two servers starting at once do not apply a migration twice (advisory lock)", async () => {
    await Promise.all([migrate(url), migrate(url), migrate(url)]);
    const rows = await q("select name, count(*)::int as n from schema_migrations group by name having count(*) > 1");
    expect(rows).toEqual([]);
  });

  it("a failing migration is rolled back and reported with its name", async () => {
    const dir = mkdtempSync("/tmp/claude-1000/s/398398724252/scratchpad/mig-");
    writeFileSync(`${dir}/001_ok.sql`, "create table mig_probe_ok (x int);");
    writeFileSync(`${dir}/002_bad.sql`, "create table mig_probe_half (x int); select * from no_such_table;");
    await q("drop table if exists mig_probe_ok, mig_probe_half; delete from schema_migrations where name in ('001_ok.sql','002_bad.sql')");
    await expect(migrate(url, new URL(`file://${dir}/`))).rejects.toThrow(/002_bad\.sql/);
    const tables = await q("select table_name from information_schema.tables where table_name like 'mig_probe%' order by 1");
    expect(tables.map((t) => t.table_name)).toEqual(["mig_probe_ok"]); // the bad one left nothing behind
    await q("drop table if exists mig_probe_ok; delete from schema_migrations where name in ('001_ok.sql','002_bad.sql')");
  });
});
