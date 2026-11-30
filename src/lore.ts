import type { Database, SqlJsStatic, SqlValue } from "sql.js";

const LORE_APPLICATION_ID = 0x4c4f5245;
const LORE_SCHEMA_VERSION = 1;

export interface LoreManifest {
  pluginId: string;
  displayName: string;
  pluginVersion: string;
  formatVersion: number;
  packageKind: string;
}

export interface LoreDependency {
  dependencyId: string;
  versionRequirement: string;
}

export interface LoreRecord {
  localId: string;
  logicalId: string;
  recordType: string;
  overrideTarget: string | null;
  payload: string;
}

export interface LorePackage {
  manifest: LoreManifest;
  dependencies: LoreDependency[];
  records: LoreRecord[];
}

function queryRows(database: Database, sql: string): SqlValue[][] {
  const result = database.exec(sql)[0];
  return result?.values ?? [];
}

function stringValue(value: SqlValue | undefined, field: string): string {
  if (typeof value !== "string") {
    throw new Error(`LORE ${field} must be text.`);
  }
  return value;
}

function integerValue(value: SqlValue | undefined, field: string): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new Error(`LORE ${field} must be an integer.`);
  }
  return value;
}

export function readLorePackage(bytes: Uint8Array, SQL: SqlJsStatic): LorePackage {
  let database: Database;
  try {
    database = new SQL.Database(bytes);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Not a readable SQLite database: ${detail}`);
  }

  try {
    const applicationId = integerValue(
      queryRows(database, "PRAGMA application_id")[0]?.[0],
      "application ID",
    );
    if (applicationId !== LORE_APPLICATION_ID) {
      throw new Error("SQLite file does not have the LORE application ID.");
    }

    const schemaVersion = integerValue(
      queryRows(database, "PRAGMA user_version")[0]?.[0],
      "schema version",
    );
    if (schemaVersion !== LORE_SCHEMA_VERSION) {
      throw new Error(`Unsupported LORE schema version ${schemaVersion}.`);
    }

    const tableRows = queryRows(
      database,
      "SELECT name FROM sqlite_master WHERE type = 'table'",
    );
    const tables = new Set(tableRows.map((row) => row[0]));
    for (const table of ["manifest", "dependencies", "records"]) {
      if (!tables.has(table)) {
        throw new Error(`LORE package is missing the ${table} table.`);
      }
    }

    const manifests = queryRows(
      database,
      `SELECT plugin_id, display_name, plugin_version, format_version, package_kind
       FROM manifest`,
    );
    if (manifests.length !== 1) {
      throw new Error("LORE manifest must contain exactly one row.");
    }
    const manifestRow = manifests[0]!;
    const manifest: LoreManifest = {
      pluginId: stringValue(manifestRow[0], "plugin ID"),
      displayName: stringValue(manifestRow[1], "display name"),
      pluginVersion: stringValue(manifestRow[2], "plugin version"),
      formatVersion: integerValue(manifestRow[3], "format version"),
      packageKind: stringValue(manifestRow[4], "package kind"),
    };
    if (manifest.formatVersion !== LORE_SCHEMA_VERSION) {
      throw new Error(
        `Manifest format version ${manifest.formatVersion} does not match schema version ${LORE_SCHEMA_VERSION}.`,
      );
    }

    const dependencies = queryRows(
      database,
      "SELECT dependency_id, version_requirement FROM dependencies ORDER BY dependency_id",
    ).map((row): LoreDependency => ({
      dependencyId: stringValue(row[0], "dependency ID"),
      versionRequirement: stringValue(row[1], "dependency version requirement"),
    }));

    const records = queryRows(
      database,
      `SELECT local_id, record_type, payload_json, override_target
       FROM records ORDER BY local_id`,
    ).map((row): LoreRecord => {
      const localId = stringValue(row[0], "record local ID");
      const recordType = stringValue(row[1], `record ${localId} type`);
      const payloadText = stringValue(row[2], `record ${localId} payload`);
      let payload: unknown;
      try {
        payload = JSON.parse(payloadText) as unknown;
      } catch {
        throw new Error(`Record ${localId} contains invalid JSON.`);
      }
      const overrideTarget = row[3] === null
        ? null
        : stringValue(row[3], `record ${localId} override target`);

      return {
        localId,
        logicalId: overrideTarget ?? `${manifest.pluginId}:${localId}`,
        recordType,
        overrideTarget,
        payload: JSON.stringify(payload, null, 2),
      };
    });

    return { manifest, dependencies, records };
  } finally {
    database.close();
  }
}
