import pg from "pg";

let pool;
const requestPool = Symbol("requestPool");

export function createPool(env) {
  const db = new pg.Pool({
    connectionString: env.CRAMLY_DATABASE_URL,
    max: 3,
    connectionTimeoutMillis: 5000,
  });
  db.on("error", () => console.warn("Database connection closed."));
  return db;
}

// Workers sockets belong to the request that created them, not the isolate.
export async function withRequestDatabase(env, dispatch, open = createPool) {
  let db;
  try {
    return await dispatch({
      ...env,
      [requestPool]: () => (db ??= open(env)),
    });
  } finally {
    if (db) await db.end();
  }
}

export function database(env) {
  if (!env.CRAMLY_DATABASE_URL) throw Error("Database is not configured");
  if (env[requestPool]) return env[requestPool]();
  return (pool ??= createPool(env));
}
