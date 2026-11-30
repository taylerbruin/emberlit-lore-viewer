const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const initSqlJs = require("sql.js");
const { readLorePackage } = require("../dist/lore.js");

test("reads the sample LORE package and its records", async () => {
  const SQL = await initSqlJs();
  const samplePath = join(__dirname, "fixtures", "sample.lore");
  const lorePackage = readLorePackage(readFileSync(samplePath), SQL);

  assert.equal(lorePackage.manifest.pluginId, "emberlit.sample.test_1");
  assert.equal(lorePackage.manifest.formatVersion, 1);
  assert.equal(lorePackage.dependencies.length, 0);
  assert.equal(lorePackage.records.length, 6);
  assert.ok(lorePackage.records.some((record) => record.recordType === "quest"));
  assert.ok(lorePackage.records.every((record) => JSON.parse(record.payload)));
});

test("rejects a SQLite database that is not marked as LORE", async () => {
  const SQL = await initSqlJs();
  const database = new SQL.Database();
  const bytes = database.export();
  database.close();

  assert.throws(() => readLorePackage(bytes, SQL), /LORE application ID/);
});

test("reads dependencies and override targets", async () => {
  const SQL = await initSqlJs();
  const database = new SQL.Database();
  database.run("PRAGMA application_id = 1280266821");
  database.run("PRAGMA user_version = 1");
  database.run(`
    CREATE TABLE manifest (
      singleton INTEGER PRIMARY KEY,
      plugin_id TEXT NOT NULL,
      display_name TEXT NOT NULL,
      plugin_version TEXT NOT NULL,
      format_version INTEGER NOT NULL,
      package_kind TEXT NOT NULL
    );
    CREATE TABLE dependencies (
      dependency_id TEXT NOT NULL,
      version_requirement TEXT NOT NULL
    );
    CREATE TABLE records (
      local_id TEXT NOT NULL,
      record_type TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      override_target TEXT
    );
  `);
  database.run(
    "INSERT INTO manifest VALUES (1, ?, ?, ?, 1, ?)",
    ["emberlit.example", "Example", "1.0.0", "base"],
  );
  database.run(
    "INSERT INTO dependencies VALUES (?, ?)",
    ["emberlit.core", "^1.0.0"],
  );
  database.run(
    "INSERT INTO records VALUES (?, ?, ?, ?)",
    ["npc_override", "npc", '{"name":"Override"}', "emberlit.core:npc"],
  );
  const bytes = database.export();
  database.close();

  const lorePackage = readLorePackage(bytes, SQL);
  assert.deepEqual(lorePackage.dependencies, [
    { dependencyId: "emberlit.core", versionRequirement: "^1.0.0" },
  ]);
  assert.equal(lorePackage.records[0].logicalId, "emberlit.core:npc");
  assert.equal(lorePackage.records[0].overrideTarget, "emberlit.core:npc");
});
