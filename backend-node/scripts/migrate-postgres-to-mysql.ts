import "dotenv/config";
import { Client as PostgresClient } from "pg";
import mysql from "mysql2/promise";

const TABLES = [
  "organisations",
  "users",
  "brokers",
  "parties",
  "factories",
  "item_categories",
  "items",
  "legal_entities",
  "party_item_rates",
  "inward_receipts",
  "inward_receipt_lines",
  "inward_receipt_item_details",
  "outward_documents",
  "outward_document_lines",
  "broker_ledger_entries"
] as const;

type TableName = typeof TABLES[number];
type ColumnInfo = { column_name: string; extra: string };
type Row = Record<string, unknown>;

function quoteMysql(identifier: string): string {
  return "`" + identifier.replace(/`/g, "``") + "`";
}
function safeValue(value: unknown): unknown {
  if (value === undefined) return null;
  if (typeof value === "bigint") return value.toString();
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof Date) return value;
  if (value && typeof value === "object") return JSON.stringify(value);
  return value;
}

async function main() {
  const sourceUrl = process.env.SOURCE_POSTGRES_URL;
  const targetUrl = process.env.TARGET_MYSQL_URL;
  if (!sourceUrl || !targetUrl) {
    throw new Error("Set SOURCE_POSTGRES_URL and TARGET_MYSQL_URL before running this migration.");
  }

  const postgres = new PostgresClient({ connectionString: sourceUrl });
  const parsed = new URL(targetUrl);
  if (parsed.protocol !== "mysql:") throw new Error("TARGET_MYSQL_URL must use mysql://");
  const sslEnabled = parsed.searchParams.has("ssl") || parsed.searchParams.has("sslaccept");
  const mysqlConnection = await mysql.createConnection({
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 3306,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: decodeURIComponent(parsed.pathname.replace(/^\//, "")),
    timezone: "Z",
    supportBigNumbers: true,
    bigNumberStrings: true,
    ...(sslEnabled ? { ssl: { rejectUnauthorized: true } } : {})
  });

  try {
    await postgres.connect();
    await mysqlConnection.query("SET time_zone = '+00:00'");

    // This is deliberately a one-shot importer for a newly provisioned empty
    // target schema. Refuse to merge into a populated database.
    for (const table of TABLES) {
      const [countRows] = await mysqlConnection.query(
        "SELECT COUNT(*) AS count FROM " + quoteMysql(table)
      ) as [Array<{count:string|number|bigint}>, unknown];
      if (BigInt(countRows[0].count) !== 0n) {
        throw new Error("Target table " + table + " is not empty. Use a new empty MySQL database.");
      }
    }

    const report: Array<{table:TableName;rows:number}> = [];
    const parentLinks: Array<{id:string;organisation_id:string;parent_item_id:string;updated_at:Date|null}> = [];

    for (const table of TABLES) {
      const sourceColumnsResult = await postgres.query<{column_name:string}>(
        "SELECT column_name FROM information_schema.columns " +
        "WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position",
        [table]
      );
      const sourceColumns = sourceColumnsResult.rows.map(row => row.column_name);
      if (!sourceColumns.length) throw new Error("Source PostgreSQL table not found: " + table);

      const [columnRows] = await mysqlConnection.query(
        "SELECT COLUMN_NAME AS column_name, EXTRA AS extra FROM information_schema.columns " +
        "WHERE table_schema = DATABASE() AND table_name = ? ORDER BY ORDINAL_POSITION",
        [table]
      ) as [ColumnInfo[], unknown];
      const targetColumns = columnRows.filter(column => !column.extra.toLowerCase().includes("generated")).map(column => column.column_name);
      const missing = sourceColumns.filter(column => !targetColumns.includes(column));
      if (missing.length) {
        throw new Error("Target table " + table + " is missing source columns: " + missing.join(", "));
      }

      const query = 'SELECT * FROM "' + table + '"';
      const sourceResult = await postgres.query(query);
      const rows = sourceResult.rows as Row[];
      if (!rows.length) {
        report.push({table,rows:0});
        continue;
      }

      const insertColumns = sourceColumns;
      const placeholdersPerRow = "(" + insertColumns.map(() => "?").join(",") + ")";
      const batchSize = 250;
      await mysqlConnection.beginTransaction();
      try {
        for (let offset = 0; offset < rows.length; offset += batchSize) {
          const batch = rows.slice(offset, offset + batchSize);
          const tuples = batch.map(() => placeholdersPerRow).join(",");
          const values: unknown[] = [];
          for (const row of batch) {
            const parentId = table === "items" ? row.parent_item_id : null;
            const parentDate = table === "items" ? row.updated_at : null;
            if (table === "items" && parentId) {
              parentLinks.push({
                id: String(row.id),
                organisation_id: String(row.organisation_id),
                parent_item_id: String(parentId),
                updated_at: parentDate instanceof Date ? parentDate : null
              });
            }
            for (const column of insertColumns) {
              const value = table === "items" && column === "parent_item_id" ? null : row[column];
              values.push(safeValue(value));
            }
          }
          await mysqlConnection.execute(
            "INSERT INTO " + quoteMysql(table) + " (" +
              insertColumns.map(quoteMysql).join(",") + ") VALUES " + tuples,
            values as any[]
          );
        }
        await mysqlConnection.commit();
      } catch (error) {
        await mysqlConnection.rollback();
        throw error;
      }

      report.push({table,rows:rows.length});
      console.log("Copied " + rows.length + " rows from " + table);
    }

    // Parent items are self-referential. Insert them after all item rows exist.
    if (parentLinks.length) {
      await mysqlConnection.beginTransaction();
      try {
        for (const link of parentLinks) {
          await mysqlConnection.execute(
            "UPDATE items SET parent_item_id = ?, updated_at = ? WHERE organisation_id = ? AND id = ?",
            [link.parent_item_id,link.updated_at,link.organisation_id,link.id]
          );
        }
        await mysqlConnection.commit();
      } catch (error) {
        await mysqlConnection.rollback();
        throw error;
      }
    }

    for (const item of report) {
      const [targetRows] = await mysqlConnection.query(
        "SELECT COUNT(*) AS count FROM " + quoteMysql(item.table)
      ) as [Array<{count:string|number|bigint}>, unknown];
      const actual = Number(targetRows[0].count);
      if (actual !== item.rows) {
        throw new Error("Row-count mismatch for " + item.table + ": source=" + item.rows + ", target=" + actual);
      }
    }

    console.log(JSON.stringify({
      status:"completed",
      source:"PostgreSQL",
      target:"MySQL",
      copied:report,
      note:"Row counts verified. Keep V1 PostgreSQL available until application-level reconciliation and restore testing are complete."
    },null,2));
  } finally {
    await postgres.end().catch(() => undefined);
    await mysqlConnection.end().catch(() => undefined);
  }
}

main().catch(error => {
  console.error("PostgreSQL to MySQL data copy failed:", error);
  process.exitCode = 1;
});
