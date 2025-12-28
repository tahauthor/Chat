import pg from "pg";
import { config } from "../config.js";

export const pool = new pg.Pool({
  connectionString: config.DATABASE_URL,
  application_name: "app-api",
  max: 10,
});

export type DbClient = pg.PoolClient;

export async function withClient<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    return await fn(client);
  } finally {
    client.release();
  }
}

export async function withTx<T>(
  fn: (client: DbClient) => Promise<T>,
  opts?: { tenantId?: string; userId?: string }
): Promise<T> {
  return await withClient(async (client) => {
    await client.query("BEGIN");
    try {
      if (opts?.tenantId) await client.query("SELECT set_config('app.tenant_id', $1, true)", [opts.tenantId]);
      if (opts?.userId) await client.query("SELECT set_config('app.user_id', $1, true)", [opts.userId]);

      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    }
  });
}

