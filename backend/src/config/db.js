import "./env.js";

const databaseUrl = process.env.DATABASE_URL;
export const postgresEnabled = Boolean(databaseUrl);

let poolPromise;
if (postgresEnabled) {
  poolPromise = import("pg").then(({ Pool }) => new Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 5000 }));
}

export async function query(text, values = []) {
  if (!postgresEnabled) throw new Error("DATABASE_URL is not configured; use the JSON store adapter.");
  const pool = await poolPromise;
  return pool.query(text, values);
}

export async function withTransaction(work) {
  if (!postgresEnabled) throw new Error("DATABASE_URL is not configured; use the JSON store adapter.");
  const pool = await poolPromise;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function closeDatabase() {
  if (poolPromise) (await poolPromise).end();
}
