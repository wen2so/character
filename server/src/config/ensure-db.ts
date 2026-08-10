import { Client } from "pg";
import { fileURLToPath } from "node:url";
import { getEnv } from "./env.js";

function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

/**
 * 确保目标数据库存在（幂等）。
 *
 * pg 驱动连接时数据库必须已存在，因此先连 postgres 自带的维护库 `postgres`
 * （连接串里 host/port/user/password 不变，仅替换库名），查 pg_database，
 * 不存在则执行 CREATE DATABASE（PG 无 IF NOT EXISTS 语法，用查询判断实现幂等）。
 * 要求连接用户有 CREATEDB 权限。
 */
export async function ensureDatabase(): Promise<void> {
  const env = getEnv();
  const dbName = new URL(env.DATABASE_URL).pathname.replace(/^\//, "");
  if (!dbName) throw new Error(`Invalid DATABASE_URL: missing database name`);

  const maintenanceUrl = new URL(env.DATABASE_URL);
  maintenanceUrl.pathname = "/postgres";

  const client = new Client({ connectionString: maintenanceUrl.toString() });
  try {
    await client.connect();
    const { rows } = await client.query<{ exists: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = $1) AS exists`,
      [dbName],
    );
    if (!rows[0]?.exists) {
      await client.query(`CREATE DATABASE ${quoteIdent(dbName)}`);
      console.log(`✅ Database "${dbName}" created`);
    } else {
      console.log(`✅ Database "${dbName}" already exists`);
    }
  } finally {
    await client.end();
  }
}

// 支持直接运行：pnpm db:ensure（tsx src/config/ensure-db.ts）
if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase()) {
  ensureDatabase()
    .then(() => {
      console.log("✅ Database ensured");
      process.exit(0);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
