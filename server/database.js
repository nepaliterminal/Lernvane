import pg from "pg";

let pool;
export function database(env) {
  if (!env.CRAMLY_DATABASE_URL) throw Error("Database is not configured");
  if (!pool) {
    pool = new pg.Pool({
      connectionString: env.CRAMLY_DATABASE_URL,
      max: 3,
      connectionTimeoutMillis: 5000,
    });
    pool.on("error", () => console.warn("Database connection closed."));
  }
  return pool;
}
