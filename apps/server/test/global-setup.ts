import pg from "pg";
import { migrate } from "../src/db.js";

export const TEST_DB = "postgres://swa:swa_dev_only@127.0.0.1:54329/swa_test";

/** Fresh swa_test database per run, migrated. */
export default async function setup() {
  const admin = new pg.Client({ connectionString: "postgres://swa:swa_dev_only@127.0.0.1:54329/swa" });
  await admin.connect();
  await admin.query("drop database if exists swa_test with (force)");
  await admin.query("create database swa_test");
  await admin.end();
  await migrate(TEST_DB);
}
